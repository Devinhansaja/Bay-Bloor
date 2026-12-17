// Everything under /api. app.js (this computer) and cloud.js (Vercel) turn each web request into:
//   { method, route, query, header(name), readBody(limit), ip, https, isOwnSite(origin) }
// and send back the { status, body, headers } returned here.
const crypto = require("node:crypto");
const { ADMIN_EMAILS, CLOUD, DATABASE_READY, LIVE, MONERIS_CONFIGURED, MONERIS_ENV, STRIPE_KEY } = require("./config.js");
const { asArray, commitBatch, db, ready, getSettings, setSetting, hasPassword, checkPassword, hashToken } = require("./db.js");
const verifyIdToken = (idToken) => require("./database/firestore.js").verifyIdToken(idToken);
const { HttpError, need } = require("./http.js");
const {
  DEFAULT_SHIPPING, cancelUnpaid, cardProvider, cleanMethods, methodSwitches, createCheckout, createManualOrder, createMonerisCheckout,
  createMonerisDirectPurchase, handleWebhook, markPaidByHand, methodsFor, paymentChecklist, paymentsReady, syncSession, verifyMonerisReceipt,
} = require("./payments.js");
const { MAX_BYTES, getPhoto, savePhoto } = require("./photos.js");
const { addCategory, allCategories, cleanCategory, deleteCategory, moveCategory, updateCategory } = require("./categories.js");
const {
  addGalleryPhoto, allGallery, cleanGalleryPhoto, deleteGalleryPhoto, liveGallery, moveGalleryPhoto, updateGalleryPhoto,
} = require("./gallery.js");
const { addPromo, allPromos, cleanPromo, deletePromo, livePromos, today, updatePromo } = require("./promos.js");
const { MAX_PHOTOS, addProduct, allProductRows, cleanProduct, shopProducts, toProduct, updateProduct } = require("./products.js");

const STATUSES = ["new", "processing", "shipped", "completed", "cancelled"];
const COOKIE = "bb_admin";
const SESSION_MS = 12 * 60 * 60 * 1000;
const MINUTE = 60_000;

const reply = (body, headers = {}) => ({ status: 200, body, headers });

async function readJson(req) {
  need((req.header("content-type") || "").startsWith("application/json"), "Expected JSON.", 415);
  const text = (await req.readBody(200_000)).toString("utf8");
  need(!text.includes("\\u0000"), "Invalid request.");
  let data = null;
  try { data = JSON.parse(text); } catch { /* handled below */ }
  need(data && typeof data === "object" && !Array.isArray(data), "Invalid request.");
  return data;
}

// Changes must come from the shop's own pages, not from another website.
const sameOrigin = (req) => need(req.isOwnSite(req.header("origin")), "Request blocked: wrong website address. Check PUBLIC_URL.", 403);

/** Counts attempts in Firestore, so the limit holds even when several copies of the server are running. */
async function limit(name, req, max, ms) {
  const now = Date.now();
  const id = crypto.createHash("sha256").update(`${name}:${req.ip}`).digest("hex"); // the address itself isn't saved
  const ref = db.collection("limits").doc(id);
  const used = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const expired = !snap.exists || (snap.data().resets_at ?? 0) <= now;
    const nextUsed = expired ? 1 : (snap.data().used ?? 0) + 1;
    const resetsAt = expired ? now + ms : snap.data().resets_at;
    tx.set(ref, { used: nextUsed, resets_at: resetsAt });
    return nextUsed;
  });
  need(used <= max, "Too many attempts. Please wait a few minutes and try again.", 429);
}

/* ---------- Admin ---------- */
const getToken = (req) => String(req.header("cookie") || "").split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
const cookie = (req, value, seconds) =>
  ({ "Set-Cookie": `${COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=${seconds}${req.https ? "; Secure" : ""}` });

const isAdminRole = (role) => String(role || "").trim().toLowerCase() === "admin";

function cleanShippingProfile(raw) {
  if (!raw || typeof raw !== "object") return null;
  const s = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  return {
    phone: s(raw.phone, 40),
    country: s(raw.country, 2).toUpperCase() || "CA",
    line1: s(raw.line1, 200),
    line2: s(raw.line2, 200),
    city: s(raw.city, 120),
    state: s(raw.state, 60),
    postal_code: s(raw.postal_code, 30),
  };
}

function publicSavedCard(card) {
  if (!card || !card.token || !card.last4) return null;
  return { brand: card.brand || "Card", last4: card.last4, expiry: card.expiry || "", name: card.name || "" };
}

async function syncUserRole(decoded, fallbackName = "") {
  const uid = decoded.uid;
  const email = String(decoded.email || "").trim().toLowerCase();
  const ref = db.collection("users").doc(uid);
  const snap = await ref.get();
  const existing = snap.exists ? snap.data() : null;
  const role = ADMIN_EMAILS.has(email) || isAdminRole(existing?.role) ? "admin" : "customer";
  const name = String(existing?.name || fallbackName || decoded.name || "").trim().slice(0, 120);
  const photoURL = String(decoded.picture || existing?.photoURL || "").trim().slice(0, 500);
  const now = Date.now();
  await ref.set({ email, name, photoURL, role, created_at: existing?.created_at || now, updated_at: now }, { merge: true });
  return {
    uid, email, name, photoURL, role,
    shipping: existing?.shipping || null,
    savedCard: publicSavedCard(existing?.savedCard),
  };
}

const PUBLIC_CACHE = { "Cache-Control": "public, max-age=15, s-maxage=60, stale-while-revalidate=600" };

async function createAdminSession(req, user) {
  const now = Date.now();
  const token = crypto.randomBytes(32).toString("base64url");
  await db.collection("sessions").doc(hashToken(token)).set({
    expires: now + SESSION_MS, email: user.email, uid: user.uid, role: "admin",
  });
  return cookie(req, token, SESSION_MS / 1000);
}

async function authSync(req) {
  sameOrigin(req);
  await limit("auth", req, 120, 15 * MINUTE);
  const { idToken, name } = await readJson(req);
  need(typeof idToken === "string" && idToken.length > 0 && idToken.length <= 10_000, "Please sign in.");
  let decoded;
  try {
    decoded = await verifyIdToken(idToken);
  } catch (err) {
    console.error("verifyIdToken failed:", err?.code || err?.message);
    if (err?.code === "auth/id-token-expired") {
      throw new HttpError(401, "Sign-in token expired. Please check your computer's date/time and try again.");
    }
    const code = err?.code ? ` (${err.code})` : "";
    throw new HttpError(401, `Invalid or expired sign-in token${code}. Please try again.`);
  }
  const user = await syncUserRole(decoded, typeof name === "string" ? name : "");
  const headers = user.role === "admin" ? await createAdminSession(req, user) : {};
  return reply({ user }, headers);
}

async function authUpdateProfile(req) {
  sameOrigin(req);
  await limit("profile", req, 20, 15 * MINUTE);
  const body = await readJson(req);
  need(typeof body.idToken === "string" && body.idToken.length > 0 && body.idToken.length <= 10_000, "Please sign in.");
  let decoded;
  try {
    decoded = await verifyIdToken(body.idToken);
  } catch {
    throw new HttpError(401, "Invalid or expired sign-in token. Please try again.");
  }
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
  need(name.length >= 1, "Please enter your name.");

  const uid = decoded.uid;
  const ref = db.collection("users").doc(uid);
  const snap = await ref.get();
  const existing = snap.exists ? snap.data() : null;
  const email = String(decoded.email || "").trim().toLowerCase();
  const role = ADMIN_EMAILS.has(email) || isAdminRole(existing?.role) ? "admin" : "customer";
  const photoURL = String(decoded.picture || existing?.photoURL || "").trim().slice(0, 500);
  const shipping = body.shipping !== undefined ? cleanShippingProfile(body.shipping) : (existing?.shipping || null);
  const savedCard = body.removeCard ? null : (existing?.savedCard || null);
  const now = Date.now();
  await ref.set({ email, name, photoURL, role, shipping, savedCard, created_at: existing?.created_at || now, updated_at: now }, { merge: true });
  return reply({ user: { uid, email, name, photoURL, role, shipping, savedCard: publicSavedCard(savedCard) } });
}

async function signIn(req) {
  await limit("login", req, 30, 15 * MINUTE);
  const { idToken } = await readJson(req);
  need(typeof idToken === "string" && idToken.length > 0 && idToken.length <= 10_000, "Please sign in with your email and password.");
  let decoded;
  try {
    decoded = await verifyIdToken(idToken);
  } catch (err) {
    console.error("verifyIdToken failed:", err?.code || err?.message);
    if (err?.code === "auth/id-token-expired") {
      throw new HttpError(401, "Sign-in token expired. Please check your computer's date/time and try again.");
    }
    const code = err?.code ? ` (${err.code})` : "";
    throw new HttpError(401, `Invalid or expired sign-in token${code}. Please try again.`);
  }
  const user = await syncUserRole(decoded);
  need(user.role === "admin", "Access denied. Only administrator accounts can access the admin panel.", 403);
  return reply({ ok: true }, await createAdminSession(req, user));
}

async function checkResetEmail(req) {
  await limit("reset", req, 5, 15 * MINUTE);
  need(ADMIN_EMAILS.size > 0, "Admin email is not configured. Set ADMIN_EMAIL in .env (or Vercel Environment Variables).", 403);
  const body = await readJson(req);
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  need(email && email.length <= 200, "Please enter your email address.");
  need(ADMIN_EMAILS.has(email), "Access denied. Only authorized administrator emails can change the password.", 403);
  return reply({ ok: true });
}

async function requireAdmin(req) {
  const token = getToken(req);
  const snap = token ? await db.collection("sessions").doc(hashToken(token)).get() : null;
  const data = snap?.exists ? snap.data() : null;
  if (!data || data.expires <= Date.now() || data.role !== "admin") throw new HttpError(401, "Please sign in.");
  if (ADMIN_EMAILS.has(data.email)) return;
  const userSnap = data.uid ? await db.collection("users").doc(data.uid).get() : null;
  need(userSnap?.exists && isAdminRole(userSnap.data().role), "Please sign in.", 401);
}

function parseAddress(address) {
  if (!address) return {};
  if (typeof address === "string") {
    try { return JSON.parse(address); } catch { return {}; }
  }
  return address;
}

async function adminData(req) {
  const [settings, ordersSnap, products, promos, categories, gallery, paidSnap] = await Promise.all([
    getSettings(),
    db.collection("orders").orderBy("created_at", "desc").limit(500).get(),
    allProductRows(),
    allPromos(),
    allCategories(),
    allGallery(),
    db.collection("orders").where("payment", "==", "paid").get(),
  ]);

  const orders = ordersSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  // A pay-later order saved before the delivery fee was set has no total yet: its items still count.
  const stats = { paid: 0, revenue: 0, fresh: 0 };
  for (const doc of paidSnap.docs) {
    const o = doc.data();
    if (Boolean(o.live) !== LIVE && o.method === "card") continue;
    stats.paid += 1;
    stats.revenue += o.total ?? o.subtotal ?? 0;
    if (o.status === "new") stats.fresh += 1;
  }

  return {
    stats, maxPhotos: MAX_PHOTOS, maxPhotoBytes: MAX_BYTES, categories, statuses: STATUSES,
    orders: orders.map((o) => ({ ...o, items: asArray(o.items), address: parseAddress(o.address) })),
    products: products.map(toProduct),
    promos, today: today(), gallery,
    settings: {
      shipping: settings.shipping_cents ?? DEFAULT_SHIPPING.CA,
      shippingUs: settings.shipping_us_cents ?? DEFAULT_SHIPPING.US,
      shippingIntl: settings.shipping_intl_cents ?? DEFAULT_SHIPPING.INTL,
      tax: settings.tax_mode ?? "canada",
      on: settings.payments_on === true,
    },
    methods: {
      etransfer: methodSwitches(settings).etransfer === true, paypal: methodSwitches(settings).paypal === true, later: methodSwitches(settings).later === true,
      etransferEmail: settings.etransfer_email || "", paypalMe: settings.paypal_me || "", live: methodsFor(settings, req.https),
    },
    payments: {
      checklist: paymentChecklist(settings, req.https), ready: paymentsReady(settings, req.https),
      provider: cardProvider(),
      mode: MONERIS_CONFIGURED ? (MONERIS_ENV === "prod" ? "live" : "test") : STRIPE_KEY ? (LIVE ? "live" : "test") : "off",
    },
  };
}

async function saveSettings(b) {
  const parseFee = (val, label) => {
    const cents = val === "" || val === null || val === undefined ? NaN : Math.round(Number(val) * 100);
    need(Number.isSafeInteger(cents) && cents >= 0 && cents <= 100_000, `Enter a valid ${label} from CAD 0 to CAD 1,000.`);
    return cents;
  };
  const ca = parseFee(b.shipping, "Canada delivery fee");
  const us = b.shippingUs === undefined ? DEFAULT_SHIPPING.US : parseFee(b.shippingUs, "USA delivery fee");
  const intl = b.shippingIntl === undefined ? DEFAULT_SHIPPING.INTL : parseFee(b.shippingIntl, "International delivery fee");
  need(["canada", "none", "stripe"].includes(b.tax), "Choose a tax option.");
  const batch = db.batch();
  await setSetting("shipping_cents", ca, batch);
  await setSetting("shipping_us_cents", us, batch);
  await setSetting("shipping_intl_cents", intl, batch);
  await setSetting("tax_mode", b.tax, batch);
  await setSetting("payments_on", b.on === true, batch);
  await batch.commit();
}

async function admin(req, route) {
  const { method } = req;
  if (method !== "GET") sameOrigin(req);
  if (route === "/login" && method === "POST") return signIn(req);
  if (route === "/reset-password" && method === "POST") return checkResetEmail(req);
  await requireAdmin(req);

  if (route === "/logout" && method === "POST") {
    const token = getToken(req);
    if (token) await db.collection("sessions").doc(hashToken(token)).delete();
    return reply({ ok: true }, cookie(req, "", 0));
  }
  if (route === "/sessions/revoke-others" && method === "POST") {
    const currentId = hashToken(getToken(req));
    const snap = await db.collection("sessions").select().get();
    const ops = snap.docs.filter((d) => d.id !== currentId).map((d) => (b) => b.delete(d.ref));
    if (ops.length) await commitBatch(ops);
    return reply({ ok: true });
  }
  if (route === "/data" && method === "GET") return reply(await adminData(req));
  if (route === "/settings" && method === "PUT") {
    await saveSettings(await readJson(req));
    return reply({ ok: true });
  }
  if (route === "/methods" && method === "PUT") {
    const saved = cleanMethods(await readJson(req));
    const batch = db.batch();
    for (const [key, value] of Object.entries(saved)) await setSetting(key, value, batch);
    await batch.commit();
    return reply({ ok: true });
  }
  if (route === "/upload" && method === "POST") return reply({ path: await savePhoto(await req.readBody(MAX_BYTES)) });

  const order = route.match(/^\/orders\/(BB-[0-9A-F]{10})$/)?.[1];
  if (order && method === "PUT") {
    const { status, payment } = await readJson(req);
    // Orders paid outside the shop: the admin says when the money arrived, or that it won't.
    if (payment === "paid") { await markPaidByHand(order); return reply({ ok: true }); }
    if (payment === "expired") { await cancelUnpaid(order); return reply({ ok: true }); }
    need(STATUSES.includes(status), "Unknown order status.");
    const ref = db.collection("orders").doc(order);
    const snap = await ref.get();
    need(snap.exists, "Order not found.", 404);
    await ref.update({ status });
    return reply({ ok: true });
  }

  if (route === "/products" && method === "POST") {
    const id = `n${crypto.randomBytes(4).toString("hex")}`;
    await addProduct(id, await cleanProduct(await readJson(req)));
    return reply({ id });
  }
  const product = route.match(/^\/products\/(\w{1,20})$/)?.[1];
  if (product && method === "PUT") {
    const body = await readJson(req);
    const snap = await db.collection("products").doc(product).get();
    need(snap.exists, "Product not found.", 404);
    const old = { id: snap.id, ...snap.data() };
    need(await updateProduct(product, await cleanProduct(body, old)), "Product not found.", 404);
    return reply({ ok: true });
  }
  if (route === "/categories" && method === "POST") return reply({ id: await addCategory(await cleanCategory(await readJson(req))) });
  const category = route.match(/^\/categories\/([a-z0-9-]{1,80})(\/move)?$/);
  if (category && method === "PUT" && category[2]) {
    await moveCategory(category[1], (await readJson(req)).step);
    return reply({ ok: true });
  }
  if (category && method === "PUT") {
    const snap = await db.collection("categories").doc(category[1]).get();
    need(snap.exists, "Category not found.", 404);
    const old = { id: snap.id, ...snap.data() };
    await updateCategory(old.id, await cleanCategory(await readJson(req), old));
    return reply({ ok: true });
  }
  if (category && method === "DELETE" && !category[2]) {
    await deleteCategory(category[1]);
    return reply({ ok: true });
  }
  if (route === "/promos" && method === "POST") return reply({ id: await addPromo(await cleanPromo(await readJson(req))) });
  const promo = route.match(/^\/promos\/(p[0-9a-f]{8})$/)?.[1];
  if (promo && method === "PUT") {
    need(await updatePromo(promo, await cleanPromo(await readJson(req))), "Offer or event not found.", 404);
    return reply({ ok: true });
  }
  if (promo && method === "DELETE") {
    need(await deletePromo(promo), "Offer or event not found.", 404);
    return reply({ ok: true });
  }
  if (route === "/gallery" && method === "POST") return reply({ id: await addGalleryPhoto(cleanGalleryPhoto(await readJson(req))) });
  const photo = route.match(/^\/gallery\/(g[0-9a-f]{8})(\/move)?$/);
  if (photo && method === "PUT" && photo[2]) {
    await moveGalleryPhoto(photo[1], (await readJson(req)).step);
    return reply({ ok: true });
  }
  if (photo && method === "PUT") {
    need(await updateGalleryPhoto(photo[1], cleanGalleryPhoto(await readJson(req))), "Photo not found.", 404);
    return reply({ ok: true });
  }
  if (photo && method === "DELETE" && !photo[2]) {
    need(await deleteGalleryPhoto(photo[1]), "Photo not found.", 404);
    return reply({ ok: true });
  }
  if (product && method === "DELETE") {
    const ref = db.collection("products").doc(product);
    const snap = await ref.get();
    need(snap.exists, "Product not found.", 404);
    await ref.delete();
    return reply({ ok: true });
  }
  throw new HttpError(404, "Not found.");
}

/* ---------- Shop ---------- */
async function checkout(req) {
  sameOrigin(req);
  await limit("checkout", req, 6, 15 * MINUTE);
  const settings = await getSettings();
  need(paymentsReady(settings, req.https), "Online payment isn't available right now.", 503);
  const body = await readJson(req);
  let userUid = null;
  if (typeof body.idToken === "string" && body.idToken.length > 0 && body.idToken.length <= 10_000) {
    try { userUid = (await verifyIdToken(body.idToken)).uid; } catch { /* proceed as guest */ }
  }
  const provider = cardProvider();
  if (provider === "moneris_direct") return reply(await createMonerisDirectPurchase(body, settings, userUid));
  if (provider === "moneris_checkout") return reply(await createMonerisCheckout(body, settings));
  // Customers come back to the same address they ordered from. sameOrigin has already checked it.
  return reply({ provider: "stripe", url: await createCheckout(body, settings, req.header("origin")) });
}

async function monerisReceipt(req) {
  sameOrigin(req);
  await limit("order", req, 30, 10 * MINUTE);
  const { ticket } = await readJson(req);
  return reply(await verifyMonerisReceipt(ticket));
}

/** An order paid by e-Transfer, PayPal or later. The admin marks it as paid when the money arrives. */
async function orderRequest(req) {
  sameOrigin(req);
  await limit("checkout", req, 8, 15 * MINUTE);
  return reply(await createManualOrder(await readJson(req), await getSettings(), req.https));
}

async function orderState(req) {
  await limit("order", req, 30, 10 * MINUTE);
  const sessionId = req.query.get("session_id") || "";
  need(/^cs_\w{5,200}$/.test(sessionId), "Order not found.", 404);
  const order = await syncSession(sessionId);
  need(order, "Order not found.", 404);
  return reply({ id: order.id, payment: order.payment }); // no personal details here
}

async function starterReply(path, get) {
  if (!get) return null;
  if (path === "/api/products") return reply(await shopProducts(null));
  if (path === "/api/config") return reply({ payments: false, shipping: null, tax: false });
  if (path === "/api/promos") return reply([]);
  if (path === "/api/gallery") return reply(await liveGallery(null));
  if (path === "/api/categories") return reply(await allCategories(null));
  return null;
}

async function route(req) {
  const { method, route: path } = req;
  const get = method === "GET" || method === "HEAD";

  if (!DATABASE_READY) {
    // Before Firebase Firestore is configured: the shop still shows starter products, categories and gallery.
    const fallback = await starterReply(path, get);
    if (fallback) return fallback;
    throw new HttpError(503, "Firebase Firestore is not connected yet. Add your service account key to .env (or Vercel) and restart.");
  }

  try {
    await ready();
  } catch (e) {
    const fallback = await starterReply(path, get);
    if (fallback) {
      console.error(`${method} ${path}: Firestore unavailable, serving starter data (${e.message})`);
      return fallback;
    }
    throw e;
  }

  if (path.startsWith("/api/admin/")) return admin(req, path.slice("/api/admin".length));
  if (path === "/api/auth/sync" && method === "POST") return authSync(req);
  if (path === "/api/auth/profile" && method === "PUT") return authUpdateProfile(req);
  if (path === "/api/stripe/webhook" && method === "POST") {
    await handleWebhook(await req.readBody(1_000_000), req.header("stripe-signature"));
    return reply({ received: true });
  }
  if (path === "/api/checkout" && method === "POST") return checkout(req);
  if (path === "/api/moneris/receipt" && method === "POST") return monerisReceipt(req);
  if (path === "/api/order-request" && method === "POST") return orderRequest(req);
  if (path === "/api/order" && method === "GET") return orderState(req);
  if (path.startsWith("/api/photo/") && get) {
    const photo = await getPhoto(path.slice("/api/photo/".length));
    need(photo, "Not found.", 404);
    return {
      status: 200,
      raw: true,
      body: photo.bytes,
      headers: {
        "Content-Type": photo.contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    };
  }
  if (path === "/api/products" && get) return reply(await shopProducts(), PUBLIC_CACHE);
  if (path === "/api/promos" && get) return reply(await livePromos(), PUBLIC_CACHE);
  if (path === "/api/gallery" && get) return reply(await liveGallery(), PUBLIC_CACHE);
  if (path === "/api/categories" && get) return reply(await allCategories(), PUBLIC_CACHE);
  if (path === "/api/config" && get) {
    const settings = await getSettings();
    const methods = methodsFor(settings, req.https);
    const taxMode = settings.tax_mode || "canada";
    return reply({
      payments: methods.card, cardProvider: cardProvider(),
      shipping: settings.shipping_cents ?? DEFAULT_SHIPPING.CA,
      shippingUs: settings.shipping_us_cents ?? DEFAULT_SHIPPING.US,
      shippingIntl: settings.shipping_intl_cents ?? DEFAULT_SHIPPING.INTL,
      taxMode, tax: taxMode !== "none", methods,
    }, PUBLIC_CACHE);
  }
  throw new HttpError(404, "Not found.");
}

/** Always returns an answer. Visitors only see the messages written for them, never details of an error. */
async function handleApi(req) {
  const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
  try {
    const answer = await route(req);
    const body = answer.raw ? answer.body : JSON.stringify(answer.body);
    return { status: answer.status, headers: { ...headers, ...answer.headers }, body };
  } catch (e) {
    const expected = e instanceof HttpError;
    if (!expected) console.error(`${req.method} ${req.route}: ${e.message}`);
    return {
      status: expected ? e.status : 500, headers,
      body: JSON.stringify({ error: expected ? e.message : "Something went wrong. Please try again." }),
    };
  }
}

module.exports = { handleApi };
