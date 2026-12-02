// Main and sub categories, managed in the admin panel. A product can be in several categories.
const crypto = require("node:crypto");
const { STARTER_CATEGORIES } = require("./category-seed.js");
const { db } = require("./db.js");
const { need } = require("./http.js");
const { isPhoto } = require("./photos.js");

const toCategory = (r) => ({ id: r.id, name: r.name, parent: r.parent, photo: r.photo });

/** All categories in display order: each main category, then its sub categories. */
async function allCategories(from = db) {
  if (!from) return STARTER_CATEGORIES;
  const rows = await from.all("SELECT * FROM categories ORDER BY sort, name");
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
  if (parent) {
    const main = await db.one("SELECT id, parent FROM categories WHERE id = ?", parent);
    need(main && !main.parent, "Choose a main category.");
    need(parent !== old?.id, "A category can't be inside itself.");
    if (old) need(!(await db.one("SELECT id FROM categories WHERE parent = ?", old.id)), "This category has sub categories, so it must stay a main category.");
  }
  const photo = text(b.photo, 300);
  need(!photo || isPhoto(photo), "Please upload the photo again.");
  const twin = await db.one("SELECT id FROM categories WHERE parent = ? AND LOWER(name) = LOWER(?) AND id <> ?", parent, name, old?.id ?? "");
  need(!twin, parent ? "That main category already has a sub category with this name." : "There's already a main category with this name.");
  return { name, parent, photo };
}

async function addCategory(values) {
  // The address part (id) is made from the names and never changes, so links keep working after a rename.
  const base = [values.parent, slug(values.name)].filter(Boolean).join("-") || `c${crypto.randomBytes(3).toString("hex")}`;
  let id = base;
  for (let n = 2; await db.one("SELECT id FROM categories WHERE id = ?", id); n++) id = `${base}-${n}`;
  await db.run(`INSERT INTO categories (id, name, parent, photo, sort) VALUES (?, ?, ?, ?, (SELECT COALESCE(MAX(sort), 0) + 1 FROM categories))`,
    id, values.name, values.parent, values.photo);
  return id;
}

const updateCategory = (id, v) => db.run("UPDATE categories SET name = ?, parent = ?, photo = ? WHERE id = ?", v.name, v.parent, v.photo, id);

/** Swaps a category with the one before or after it among its siblings. */
async function moveCategory(id, step) {
  need(step === -1 || step === 1, "Choose up or down.");
  await db.transaction(async (t) => {
    const me = await t.one("SELECT id, parent, sort FROM categories WHERE id = ?", id);
    need(me, "Category not found.", 404);
    const siblings = await t.all("SELECT id, sort FROM categories WHERE parent = ? ORDER BY sort, name", me.parent);
    const i = siblings.findIndex((s) => s.id === id);
    const other = siblings[i + step];
    if (!other) return;
    // Number the siblings again first, so equal numbers can't stop the swap.
    for (const [n, s] of siblings.entries()) s.sort = n;
    [siblings[i].sort, siblings[i + step].sort] = [siblings[i + step].sort, siblings[i].sort];
    for (const s of siblings) await t.run("UPDATE categories SET sort = ? WHERE id = ?", s.sort, s.id);
  });
}

/** Deletes a category. Its products stay, just without it. Offer buttons that opened it go to All Products. */
async function deleteCategory(id) {
  await db.transaction(async (t) => {
    need(await t.one("SELECT id FROM categories WHERE id = ?", id), "Category not found.", 404);
    need(!(await t.one("SELECT id FROM categories WHERE parent = ?", id)), "Move or delete its sub categories first.", 409);
    for (const p of await t.all("SELECT id, tags FROM products")) {
      const tags = JSON.parse(p.tags);
      if (tags.includes(id)) await t.run("UPDATE products SET tags = ? WHERE id = ?", JSON.stringify(tags.filter((x) => x !== id)), p.id);
    }
    await t.run("UPDATE promos SET link = 'collection:all' WHERE link = ?", `collection:${id}`);
    await t.run("DELETE FROM categories WHERE id = ?", id);
  });
}

module.exports = { allCategories, validTags, cleanCategory, addCategory, updateCategory, moveCategory, deleteCategory };
