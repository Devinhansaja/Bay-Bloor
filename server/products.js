// Turns saved products into what the pages need, and checks products saved in the admin panel.
const { asArray, db, starterProducts } = require("./db.js");
const { need } = require("./http.js");
const { isPhoto } = require("./photos.js");
const { validTags } = require("./categories.js");

const MAX_PHOTOS = 5;
const MAX_PER_ORDER = 20;

const toProduct = (r) => ({
  id: r.id, name: r.name, desc: r.description ?? "", price: r.price_cents / 100, photos: asArray(r.photos),
  sizes: asArray(r.sizes), tags: asArray(r.tags), rating: r.rating ?? null, reviews: r.reviews ?? null,
  inStock: Boolean(r.in_stock), visible: Boolean(r.visible),
  tagNo: r.tag_no ?? "", colours: asArray(r.colours), qty: r.qty ?? null,
  shipping: r.shipping_cents == null ? null : r.shipping_cents / 100,
  was: r.was_cents ? r.was_cents / 100 : null,
});

// What shoppers get: the most they can order, not the full stock count.
const toShopProduct = (r) => {
  const { qty, visible, ...p } = toProduct(r);
  return { ...p, inStock: p.inStock && qty !== 0, max: Math.min(MAX_PER_ORDER, qty ?? MAX_PER_ORDER) };
};

const bySortThenId = (a, b) => (a.sort ?? 0) - (b.sort ?? 0) || a.id.localeCompare(b.id);

async function allProductRows() {
  const snap = await db.collection("products").get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort(bySortThenId);
}

async function shopProducts(from = db) {
  if (!from) return starterProducts;
  return (await allProductRows()).filter((r) => Boolean(r.visible)).map(toShopProduct);
}

/** Checks a product from the admin panel. `old` is the saved product when editing. */
async function cleanProduct(b, old = null) {
  const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const list = (v) => (Array.isArray(v) ? v : []);
  const empty = (v) => v === undefined || v === null || v === "";
  const options = (v) => [...new Set(list(v).map((s) => text(s, 40)).filter(Boolean))].slice(0, 20);

  const name = text(b.name, 120);
  need(name, "Please enter a product name.");

  need(!empty(b.price), "Please enter a price.");
  const cents = Math.round(Number(b.price) * 100);
  need(Number.isSafeInteger(cents) && cents >= 50 && cents <= 10_000_000, "Enter a price from CA$ 0.50 to CA$ 100,000.");

  // After a price drop the shop can show the old price crossed out. It must be higher than the new price.
  const was = empty(b.was) ? null : Math.round(Number(b.was) * 100);
  need(was === null || (Number.isSafeInteger(was) && was <= 10_000_000), "Enter the old price in CAD, or choose to show the new price only.");
  need(was === null || was > cents, "The old price must be higher than the new price.");

  const tags = await validTags();
  const photos = list(b.photos).filter(isPhoto);
  need(photos.length, "Please add at least one photo.");
  // Older products may have more than 5 photos. They can keep those, but not add others.
  const before = old ? asArray(old.photos) : [];
  need(photos.length <= MAX_PHOTOS || (photos.length <= before.length && photos.every((p) => before.includes(p))), `You can add up to ${MAX_PHOTOS} photos.`);

  const tagNo = text(b.tagNo, 40).replace(/^#\s*/, "");
  if (tagNo) {
    const lower = tagNo.toLowerCase();
    const snap = await db.collection("products").select("name", "tag_no").get();
    const same = snap.docs.find((d) => d.id !== (old?.id ?? "") && String(d.data().tag_no || "").toLowerCase() === lower);
    need(!same, `${same?.data().name} already uses this tag number.`);
  }

  const qtyProvided = !old || b.qty !== undefined;
  let qty = null;
  if (qtyProvided) {
    need(!empty(b.qty), "Please enter the quantity in stock.");
    qty = Number(b.qty);
    need(Number.isInteger(qty) && qty >= 0 && qty <= 100_000, "Enter a whole number for quantity (0 or more).");
  }
  const shipping = empty(b.shipping) ? null : Math.round(Number(b.shipping) * 100);
  need(shipping === null || (Number.isSafeInteger(shipping) && shipping >= 0 && shipping <= 100_000), "Enter a shipping cost from CAD 0 to CAD 1,000, or leave it empty.");

  const cleanTags = [...new Set(list(b.tags))].filter((t) => tags.has(t));
  need(cleanTags.some((t) => t !== "featured"), "Please select at least one category.");

  return {
    name, description: text(b.desc, 1000), price_cents: cents, photos,
    sizes: options(b.sizes), tags: cleanTags,
    in_stock: b.inStock !== false, visible: b.visible !== false,
    tag_no: tagNo, colours: options(b.colours), shipping_cents: shipping, was_cents: was,
    // Left out when it wasn't edited, so saving a product can't undo a sale made meanwhile.
    ...(qtyProvided ? { qty } : {}),
  };
}

async function addProduct(id, values) {
  const snap = await db.collection("products").select("sort").get();
  let minSort = 0;
  for (const doc of snap.docs) {
    const s = doc.data().sort;
    if (typeof s === "number" && s < minSort) minSort = s;
  }
  await db.collection("products").doc(id).set({
    rating: null, reviews: null, ...values, sort: minSort - 1,
  });
}

async function updateProduct(id, values) {
  const ref = db.collection("products").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return 0;
  await ref.update(values);
  return 1;
}

module.exports = { MAX_PHOTOS, MAX_PER_ORDER, toProduct, allProductRows, shopProducts, cleanProduct, addProduct, updateProduct };
