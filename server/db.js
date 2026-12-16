// Firestore collections, settings, first-start seeding and admin passwords.
const crypto = require("node:crypto");
const config = require("./config.js");
const { ADMIN_PASSWORD, CLOUD, DATABASE_READY } = config;
const { OLD_COLLECTIONS, STARTER_CATEGORIES, convertTags } = require("./category-seed.js");
const { STARTER_GALLERY } = require("./gallery-seed.js");
const starterProducts = require("./starter-products.json");

let db = null; // stays empty until Firebase Firestore credentials are configured
let initError = null;
if (DATABASE_READY) {
  try {
    db = require("./database/firestore.js").open(config);
  } catch (e) {
    initError = e;
    console.error(`Firebase Firestore init failed: ${e.message}`);
  }
}

// Raise this when starter data / migrations change.
const VERSION = 8;

/** Parses an array field whether stored natively in Firestore or as legacy JSON text. */
const asArray = (v) => {
  if (Array.isArray(v)) return v;
  if (typeof v === "string") {
    try { const parsed = JSON.parse(v); return Array.isArray(parsed) ? parsed : []; } catch { return []; }
  }
  return [];
};

/** Commits Firestore write callbacks in safe batches of 400 (Firestore limit is 500). */
async function commitBatch(ops) {
  for (let i = 0; i < ops.length; i += 400) {
    const batch = db.batch();
    for (const op of ops.slice(i, i + 400)) op(batch);
    await batch.commit();
  }
}

/* ---------- Settings ---------- */
async function getSettings() {
  const snap = await db.collection("settings").get();
  const out = {};
  for (const doc of snap.docs) out[doc.id] = doc.data().value;
  return out;
}

async function setSetting(key, value, writer = null) {
  const ref = db.collection("settings").doc(key);
  if (writer) {
    writer.set(ref, { value });
    return;
  }
  await ref.set({ value });
}

/* ---------- Changes the store asked for, made once ---------- */
// Version 7 (December 2026): the category is called "Ballroom Dancing Costumes", not just "Ballroom",
// and the black dance dress belongs with the dancing costumes, not with yoga wear.
async function storeChanges7() {
  const ballroomRef = db.collection("categories").doc("women-ballroom");
  const dressRef = db.collection("products").doc("nba7f130b");
  const [ballroomSnap, dressSnap] = await Promise.all([ballroomRef.get(), dressRef.get()]);

  const ops = [];
  if (ballroomSnap.exists && ballroomSnap.data().name === "Ballroom") {
    ops.push((b) => b.update(ballroomRef, { name: "Ballroom Dancing Costumes" }));
  }
  if (dressSnap.exists && ballroomSnap.exists) {
    const tags = asArray(dressSnap.data().tags);
    if (tags.includes("women-yoga")) {
      const moved = [...new Set(tags.map((tag) => (tag === "women-yoga" ? "women-ballroom" : tag)))];
      ops.push((b) => b.update(dressRef, { tags: moved }));
    }
  }
  if (ops.length) await commitBatch(ops);
}

// Version 8: Move the 10 display-only costumes out of products (they live in Gallery) and leave Casual Wear blank for now.
const GALLERY_ONLY_PRODUCT_IDS = [
  "peach_dress", "red_gown", "red_bow_gown", "pink_lace", "navy_dress",
  "floral_dress", "green_suit", "beige_outfit", "holiday_dress", "sailor_costume",
];
async function storeChanges8() {
  const ops = [];
  for (const id of GALLERY_ONLY_PRODUCT_IDS) {
    ops.push((b) => b.delete(db.collection("products").doc(id)));
  }
  const casualSnap = await db.collection("products").select("tags").get();
  for (const doc of casualSnap.docs) {
    if (GALLERY_ONLY_PRODUCT_IDS.includes(doc.id)) continue;
    const tags = asArray(doc.data().tags);
    if (tags.includes("men-casual") || tags.includes("women-casual")) {
      const next = tags.filter((t) => t !== "men-casual" && t !== "women-casual");
      if (!next.some((t) => t.startsWith("men-") || t === "men") && tags.includes("men-casual")) next.push("men");
      if (!next.some((t) => t.startsWith("women-") || t === "women") && tags.includes("women-casual")) next.push("women");
      ops.push((b) => b.update(doc.ref, { tags: next }));
    }
  }
  if (ops.length) await commitBatch(ops);
}

/* ---------- First start ---------- */
async function addStarterProducts() {
  const existing = new Set((await db.collection("products").select().get()).docs.map((d) => d.id));
  const ops = [];
  for (const [i, p] of starterProducts.entries()) {
    if (existing.has(p.id)) continue;
    const ref = db.collection("products").doc(p.id);
    ops.push((b) => b.set(ref, {
      name: p.name,
      description: p.desc || "",
      price_cents: Math.round(p.price * 100),
      photos: p.photos || [],
      sizes: p.sizes || [],
      tags: p.tags || [],
      rating: p.rating ?? null,
      reviews: p.reviews ?? null,
      in_stock: true,
      visible: true,
      sort: i,
      tag_no: p.tagNo || "",
      colours: p.colours || [],
      qty: null,
      shipping_cents: null,
      was_cents: null,
    }));
  }
  if (ops.length) await commitBatch(ops);
}

/** Adds the first main and sub categories, and moves products and offer buttons onto them. Runs once. */
async function addStarterCategories() {
  const existing = new Set((await db.collection("categories").select().get()).docs.map((d) => d.id));
  const ops = [];
  for (const [i, c] of STARTER_CATEGORIES.entries()) {
    if (existing.has(c.id)) continue;
    const ref = db.collection("categories").doc(c.id);
    ops.push((b) => b.set(ref, { name: c.name, parent: c.parent || "", photo: c.photo || "", sort: i }));
  }

  const productsSnap = await db.collection("products").get();
  for (const doc of productsSnap.docs) {
    const tags = asArray(doc.data().tags);
    ops.push((b) => b.update(doc.ref, { tags: convertTags(tags) }));
  }

  const promosSnap = await db.collection("promos").get();
  for (const doc of promosSnap.docs) {
    const link = doc.data().link || "";
    for (const [old, now] of Object.entries(OLD_COLLECTIONS)) {
      if (link === `collection:${old}`) {
        ops.push((b) => b.update(doc.ref, { link: `collection:${now}` }));
        break;
      }
    }
  }

  if (ops.length) await commitBatch(ops);
  await setSetting("categories_seeded", true);
}

async function addStarterGallery() {
  const existing = new Set((await db.collection("gallery").select().get()).docs.map((d) => d.id));
  const now = Date.now();
  const ops = [];
  for (const [i, g] of STARTER_GALLERY.entries()) {
    if (existing.has(g.id)) continue;
    const ref = db.collection("gallery").doc(g.id);
    ops.push((b) => b.set(ref, {
      photo: g.photo, title: g.title, details: g.details, visible: true, sort: i, created_at: now + i,
    }));
  }
  if (ops.length) await commitBatch(ops);
  await setSetting("gallery_seeded", true);
}

async function prepare() {
  if (!db) {
    throw new Error(initError
      ? `Firebase Firestore failed to initialize: ${initError.message}`
      : "Firebase Firestore is not configured. Save firebase-service-account.json in the project root or set FIREBASE_* variables in .env.");
  }
  const settings = await getSettings();
  if (settings.version === VERSION && settings.seeded && settings.categories_seeded && settings.gallery_seeded) return;

  if (!settings.seeded) {
    await addStarterProducts();
    await setSetting("seeded", true);
  }
  if (!settings.categories_seeded) {
    await addStarterCategories();
  }
  if (!settings.gallery_seeded) {
    await addStarterGallery();
  }
  if ((settings.version ?? 0) < 7) {
    await storeChanges7();
  }
  if ((settings.version ?? 0) < 8) {
    await storeChanges8();
  }
  if (settings.version !== VERSION) {
    await setSetting("version", VERSION);
  }
}

let preparing = null;
/** Makes sure starter data exists in Firestore. If it fails, the next request tries again. */
function ready() {
  preparing ??= prepare().catch((e) => { preparing = null; throw e; });
  return preparing;
}

/* ---------- Admin password ---------- */
const MIN_PASSWORD = 10;
const scrypt = (password, salt) => new Promise((resolve, reject) => {
  crypto.scrypt(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (err, key) => (err ? reject(err) : resolve(key)));
});
const sha256 = (text) => crypto.createHash("sha256").update(text).digest();

async function setPassword(password) {
  await ready();
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt);
  await setSetting("admin_password", { salt: salt.toString("hex"), hash: hash.toString("hex") });
  // Sign out everywhere
  const sessionsSnap = await db.collection("sessions").select().get();
  if (sessionsSnap.docs.length) {
    await commitBatch(sessionsSnap.docs.map((doc) => (b) => b.delete(doc.ref)));
  }
}

async function hasPassword() {
  if (CLOUD) return ADMIN_PASSWORD.length >= MIN_PASSWORD;
  await ready();
  return Boolean((await getSettings()).admin_password);
}

async function checkPassword(password) {
  if (CLOUD) return ADMIN_PASSWORD.length >= MIN_PASSWORD && crypto.timingSafeEqual(sha256(password), sha256(ADMIN_PASSWORD));
  const saved = (await getSettings()).admin_password;
  const hash = await scrypt(password, saved ? Buffer.from(saved.salt, "hex") : Buffer.alloc(16));
  return Boolean(saved) && crypto.timingSafeEqual(hash, Buffer.from(saved.hash, "hex"));
}

// Only this hash of a sign-in is saved. Online, it includes the password, so changing the password signs everyone out.
const hashToken = (token) => crypto.createHmac("sha256", `bay-and-bloor:${ADMIN_PASSWORD}`).update(token).digest("hex");

/** The starter products with the new categories, for the online shop before a database is connected. */
const starterShopProducts = starterProducts.map((p) => ({ ...p, tags: convertTags(p.tags) }));

module.exports = {
  db, ready, asArray, commitBatch, starterProducts: starterShopProducts,
  getSettings, setSetting, setPassword, hasPassword, checkPassword, hashToken, MIN_PASSWORD,
};
