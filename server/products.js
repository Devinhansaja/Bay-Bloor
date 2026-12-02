// Turns saved products into what the pages need, and checks products saved in the admin panel.
const { db, starterProducts } = require("./db.js");
const { need } = require("./http.js");
const { isPhoto } = require("./photos.js");
const { validTags } = require("./categories.js");

const MAX_PHOTOS = 5;
const MAX_PER_ORDER = 20;

const toProduct = (r) => ({
  id: r.id, name: r.name, desc: r.description, price: r.price_cents / 100, photos: JSON.parse(r.photos),
  sizes: JSON.parse(r.sizes), tags: JSON.parse(r.tags), rating: r.rating, reviews: r.reviews,
  inStock: Boolean(r.in_stock), visible: Boolean(r.visible),
  tagNo: r.tag_no, colours: JSON.parse(r.colours), qty: r.qty, shipping: r.shipping_cents === null ? null : r.shipping_cents / 100,
  was: r.was_cents ? r.was_cents / 100 : null,
});

// What shoppers get: the most they can order, not the full stock count.
const toShopProduct = (r) => {
  const { qty, visible, ...p } = toProduct(r);
  return { ...p, inStock: p.inStock && qty !== 0, max: Math.min(MAX_PER_ORDER, qty ?? MAX_PER_ORDER) };
};

async function shopProducts() {
  if (!db) return starterProducts;
  return (await db.all("SELECT * FROM products WHERE visible = 1 ORDER BY sort, id")).map(toShopProduct);
}

/** Checks a product from the admin panel. `old` is the saved product when editing. */
async function cleanProduct(b, old = null) {
  const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const list = (v) => (Array.isArray(v) ? v : []);
  const empty = (v) => v === undefined || v === null || v === "";
  const options = (v) => JSON.stringify([...new Set(list(v).map((s) => text(s, 40)).filter(Boolean))].slice(0, 20));

  const name = text(b.name, 120);
  need(name, "Please enter a product name.");

  // No price (saved as 0) shows "Contact us for price". Checkout refuses these products.
  const cents = b.price === "" || b.price === null ? 0 : Math.round(Number(b.price) * 100);
  need(Number.isSafeInteger(cents) && (cents === 0 || cents >= 50) && cents <= 10_000_000, "Enter a price from CAD 0.50 to CAD 100,000, or leave it empty.");

  // After a price drop the shop can show the old price crossed out. It must be higher than the new price.
  const was = empty(b.was) ? null : Math.round(Number(b.was) * 100);
  need(was === null || (Number.isSafeInteger(was) && was <= 10_000_000), "Enter the old price in CAD, or choose to show the new price only.");
  need(was === null || cents > 0, "Enter the new price before showing an old price.");
  need(was === null || was > cents, "The old price must be higher than the new price.");

  const tags = await validTags();
  const photos = list(b.photos).filter(isPhoto);
  need(photos.length, "Please add at least one photo.");
  // Older products may have more than 5 photos. They can keep those, but not add others.
  const before = old ? JSON.parse(old.photos) : [];
  need(photos.length <= MAX_PHOTOS || (photos.length <= before.length && photos.every((p) => before.includes(p))), `You can add up to ${MAX_PHOTOS} photos.`);

  const tagNo = text(b.tagNo, 40).replace(/^#\s*/, "");
  const same = tagNo && await db.one("SELECT name FROM products WHERE LOWER(tag_no) = LOWER(?) AND id <> ?", tagNo, old?.id ?? "");
  need(!same, `${same?.name} already uses this tag number.`);

  const qty = empty(b.qty) ? null : Number(b.qty);
  need(qty === null || (Number.isInteger(qty) && qty >= 0 && qty <= 100_000), "Enter a whole number for quantity, or leave it empty.");
  const shipping = empty(b.shipping) ? null : Math.round(Number(b.shipping) * 100);
  need(shipping === null || (Number.isSafeInteger(shipping) && shipping >= 0 && shipping <= 100_000), "Enter a shipping cost from CAD 0 to CAD 1,000, or leave it empty.");

  return {
    name, description: text(b.desc, 1000), price_cents: cents, photos: JSON.stringify(photos),
    sizes: options(b.sizes), tags: JSON.stringify([...new Set(list(b.tags))].filter((t) => tags.has(t))),
    in_stock: b.inStock === false ? 0 : 1, visible: b.visible === false ? 0 : 1,
    tag_no: tagNo, colours: options(b.colours), shipping_cents: shipping, was_cents: was,
    // Left out when it wasn't edited, so saving a product can't undo a sale made meanwhile.
    ...(old && b.qty === undefined ? {} : { qty }),
  };
}

async function addProduct(id, values) {
  const columns = Object.keys(values); // fixed names from cleanProduct, never from the browser
  await db.run(`INSERT INTO products (id, sort, ${columns.join(", ")})
    VALUES (?, (SELECT COALESCE(MIN(sort), 0) - 1 FROM products), ${columns.map(() => "?").join(", ")})`, id, ...Object.values(values));
}

async function updateProduct(id, values) {
  const columns = Object.keys(values);
  return db.run(`UPDATE products SET ${columns.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`, ...Object.values(values), id);
}

module.exports = { MAX_PHOTOS, MAX_PER_ORDER, toProduct, shopProducts, cleanProduct, addProduct, updateProduct };
