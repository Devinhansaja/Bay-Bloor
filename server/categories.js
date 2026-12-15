// Main and sub categories, managed in the admin panel. A product can be in several categories.
const crypto = require("node:crypto");
const { STARTER_CATEGORIES } = require("./category-seed.js");
const { asArray, commitBatch, db } = require("./db.js");
const { need } = require("./http.js");
const { isPhoto } = require("./photos.js");

const toCategory = (r) => ({ id: r.id, name: r.name, parent: r.parent ?? "", photo: r.photo ?? "" });
const bySortThenName = (a, b) => (a.sort ?? 0) - (b.sort ?? 0) || (a.name || "").localeCompare(b.name || "");

/** All categories in display order: each main category, then its sub categories. */
async function allCategories(from = db) {
  if (!from) return STARTER_CATEGORIES;
  const snap = await from.collection("categories").get();
  const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort(bySortThenName);
  const mains = rows.filter((r) => !r.parent);
  return mains.flatMap((m) => [m, ...rows.filter((r) => r.parent === m.id)]).map(toCategory);
}

/** What a product can be put in: the categories, plus the Featured list. */
async function validTags(from = db) {
  return new Set(["featured", ...(await allCategories(from)).map((c) => c.id)]);
}

function slug(name) {
  return name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);
}

/** Checks a category from the admin panel. `old` is the saved category when editing. */
async function cleanCategory(b, old = null) {
  const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const name = text(b.name, 40);
  need(name, "Please enter a category name.");
  const parent = text(b.parent, 60);

  const snap = await db.collection("categories").get();
  const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  if (parent) {
    const main = rows.find((r) => r.id === parent);
    need(main && !main.parent, "Choose a main category.");
    need(parent !== old?.id, "A category can't be inside itself.");
    if (old) need(!rows.some((r) => r.parent === old.id), "This category has sub categories, so it must stay a main category.");
  }
  const photo = text(b.photo, 300);
  need(!photo || isPhoto(photo), "Please upload the photo again.");
  const lower = name.toLowerCase();
  const twin = rows.find((r) => (r.parent || "") === parent && String(r.name || "").toLowerCase() === lower && r.id !== (old?.id ?? ""));
  need(!twin, parent ? "That main category already has a sub category with this name." : "There's already a main category with this name.");
  return { name, parent, photo };
}

async function addCategory(values) {
  // The address part (id) is made from the names and never changes, so links keep working after a rename.
  const base = [values.parent, slug(values.name)].filter(Boolean).join("-") || `c${crypto.randomBytes(3).toString("hex")}`;
  const snap = await db.collection("categories").select("sort").get();
  const existing = new Set(snap.docs.map((d) => d.id));
  let maxSort = 0;
  for (const doc of snap.docs) {
    const s = doc.data().sort;
    if (typeof s === "number" && s > maxSort) maxSort = s;
  }
  let id = base;
  for (let n = 2; existing.has(id); n++) id = `${base}-${n}`;
  await db.collection("categories").doc(id).set({
    name: values.name, parent: values.parent, photo: values.photo, sort: maxSort + 1,
  });
  return id;
}

async function updateCategory(id, v) {
  const ref = db.collection("categories").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return 0;
  await ref.update({ name: v.name, parent: v.parent, photo: v.photo });
  return 1;
}

/** Swaps a category with the one before or after it among its siblings. */
async function moveCategory(id, step) {
  need(step === -1 || step === 1, "Choose up or down.");
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(db.collection("categories"));
    const rows = snap.docs.map((d) => ({ id: d.id, ref: d.ref, ...d.data() }));
    const me = rows.find((r) => r.id === id);
    need(me, "Category not found.", 404);
    const siblings = rows.filter((r) => (r.parent || "") === (me.parent || "")).sort(bySortThenName);
    const i = siblings.findIndex((s) => s.id === id);
    const other = siblings[i + step];
    if (!other) return;
    // Number the siblings again first, so equal numbers can't stop the swap.
    for (const [n, s] of siblings.entries()) s.sort = n;
    [siblings[i].sort, siblings[i + step].sort] = [siblings[i + step].sort, siblings[i].sort];
    for (const s of siblings) tx.update(s.ref, { sort: s.sort });
  });
}

/** Deletes a category. Its products stay, just without it. Offer buttons that opened it go to All Products. */
async function deleteCategory(id) {
  const catRef = db.collection("categories").doc(id);
  const [catSnap, subSnap] = await Promise.all([
    catRef.get(),
    db.collection("categories").where("parent", "==", id).limit(1).get(),
  ]);
  need(catSnap.exists, "Category not found.", 404);
  need(subSnap.empty, "Move or delete its sub categories first.", 409);

  const [productsSnap, promosSnap] = await Promise.all([
    db.collection("products").select("tags").get(),
    db.collection("promos").where("link", "==", `collection:${id}`).get(),
  ]);

  const ops = [];
  for (const doc of productsSnap.docs) {
    const tags = asArray(doc.data().tags);
    if (tags.includes(id)) {
      ops.push((b) => b.update(doc.ref, { tags: tags.filter((x) => x !== id) }));
    }
  }
  for (const doc of promosSnap.docs) {
    ops.push((b) => b.update(doc.ref, { link: "collection:all" }));
  }
  ops.push((b) => b.delete(catRef));
  await commitBatch(ops);
}

module.exports = { allCategories, validTags, cleanCategory, addCategory, updateCategory, moveCategory, deleteCategory };
