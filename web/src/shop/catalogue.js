import { money } from "../shared/format.js";

export { photoUrl } from "../shared/format.js";

export const EMAIL = "info@bayandbloordesigners.com";
export const PHONE = "+1 647-515-7589";
export const PHONE_LINK = "tel:+16475157589";
export const MAX_PER_PRODUCT = 20;
export const NO_SIZE = "To confirm"; // the product has no sizes listed, so the customer types one
export const DEFAULT_SIZES = ["S", "M", "L", "XL", "XXL"];

/* ---------- Product helpers ---------- */
export const hasPrice = (p) => p.price > 0; // without a price, customers ask by email instead of buying
export const priceText = (p) => (hasPrice(p) ? money(p.price) : "Coming soon");
export const photoOf = (p) => p.photos[0] || "images/logo.png";
export const sizesOf = (p) => (p.sizes?.length ? p.sizes : DEFAULT_SIZES);
export const coloursOf = (p) => p.colours || [];
export const maxOf = (p) => p.max ?? MAX_PER_PRODUCT; // the most one customer can order, from the stock count
export const itemNumber = (p) => p.tagNo || p.id;
export const inBag = (cart, id) => cart.reduce((n, line) => n + (line.id === id ? line.qty : 0), 0);

// Titles for the lists that aren't categories
const LIST_TITLES = {
  featured: ["Featured", "Featured Pieces"], all: ["Shop", "All Products"], wishlist: ["Saved", "Your Wishlist"],
};

/** Quick lookups for the categories from the admin panel. */
export function categoryTools(categories) {
  const catById = new Map(categories.map((c) => [c.id, c]));
  const mains = categories.filter((c) => !c.parent);
  const subsOf = (id) => categories.filter((c) => c.parent === id);
  /** A main category also holds everything in its sub categories. */
  const idsIn = (id) => [id, ...subsOf(id).map((c) => c.id)];
  return { categories, catById, mains, subsOf, idsIn };
}

export const isList = (filter, cats) => Boolean(LIST_TITLES[filter] || cats.catById.has(filter));

/** The small and large title over the product list. */
export function titleFor(filter, cats) {
  if (LIST_TITLES[filter]) return LIST_TITLES[filter];
  const c = cats.catById.get(filter);
  if (!c) return LIST_TITLES.all;
  return [c.parent ? cats.catById.get(c.parent)?.name || "Collection" : "Collection", c.name];
}

export function findProducts(products, { filter, query, wishlist }, cats) {
  const q = query.trim().toLowerCase();
  const names = (p) => p.tags.map((t) => cats.catById.get(t)?.name || "").join(" ");
  return products.filter((p) => {
    if (q) return `${p.name} #${p.tagNo || ""} ${coloursOf(p).join(" ")} ${p.desc} ${names(p)}`.toLowerCase().includes(q);
    if (filter === "wishlist") return wishlist.includes(p.id);
    if (filter === "featured") return p.tags.includes("featured");
    if (!cats.catById.has(filter)) return true; // All Products, or a category that was deleted
    const ids = cats.idsIn(filter);
    return p.tags.some((t) => ids.includes(t));
  });
}

/** The picture for a category: its own photo, or the first photo of a product in it. */
export function categoryPhoto(c, products, cats) {
  if (c.photo) return c.photo;
  const ids = cats.idsIn(c.id);
  return products.find((p) => p.tags.some((t) => ids.includes(t)))?.photos[0] || "images/logo.png";
}

/** Keeps only saved lines that can still be ordered, and lowers quantities if stock has gone down. */
export function cleanCart(saved, byId) {
  const cart = [];
  for (const item of saved) {
    const p = item && byId.get(item.id);
    if (!p || !hasPrice(p) || p.inStock === false) continue;
    const colours = coloursOf(p);
    const colour = colours.length < 2 ? colours[0] || "" : item.colour;
    if (colours.length && !colours.includes(colour)) continue;
    const sizes = sizesOf(p);
    if (!sizes.includes(item.size) && (p.sizes?.length || item.size !== NO_SIZE)) continue;
    if (!Number.isInteger(item.qty) || item.qty < 1) continue;
    const qty = Math.min(item.qty, maxOf(p) - inBag(cart, p.id));
    if (qty > 0) cart.push({ id: p.id, size: item.size, colour, qty });
  }
  return cart;
}

const CANADA_TAX = {
  ON: { rate: 0.13, label: "HST (13%)" },
  NB: { rate: 0.15, label: "HST (15%)" },
  NL: { rate: 0.15, label: "HST (15%)" },
  PE: { rate: 0.15, label: "HST (15%)" },
  NS: { rate: 0.14, label: "HST (14%)" },
  BC: { rate: 0.12, label: "GST + PST (12%)" },
  MB: { rate: 0.12, label: "GST + RST (12%)" },
  SK: { rate: 0.11, label: "GST + PST (11%)" },
  QC: { rate: 0.14975, label: "GST + QST (14.975%)" },
  AB: { rate: 0.05, label: "GST (5%)" },
  NT: { rate: 0.05, label: "GST (5%)" },
  NU: { rate: 0.05, label: "GST (5%)" },
  YT: { rate: 0.05, label: "GST (5%)" },
};

/** Store shipping fee in cents for the selected country (CA, US, or International). */
export function shippingForCountry(config, country = "CA") {
  if (country === "CA") return Number.isInteger(config.shipping) ? config.shipping : null;
  if (country === "US") return Number.isInteger(config.shippingUs) ? config.shippingUs : config.shipping ?? null;
  return Number.isInteger(config.shippingIntl) ? config.shippingIntl : config.shipping ?? null;
}

/** Calculates Canadian provincial tax (in dollars) or 0 for international exports. */
export function calculateTax(taxMode, country, state, taxableDollars) {
  if (taxMode !== "canada" || taxableDollars === null) return { amount: 0, label: "" };
  if (country !== "CA") return { amount: 0, label: "Tax (International export)" };
  const info = CANADA_TAX[state];
  if (!info) return { amount: 0, label: "Tax" };
  return { amount: Math.round(taxableDollars * 100 * info.rate) / 100, label: info.label };
}

/**
 * Items with their own shipping cost pay it for each piece. The store's fee is added once for the other items.
 * The server works this out again at checkout. Returns null if the store's fee isn't known yet.
 */
export function deliveryCost(cart, byId, storeFeeCents) {
  let total = 0, needsStoreFee = false;
  for (const line of cart) {
    const own = byId.get(line.id).shipping ?? null;
    if (own === null) needsStoreFee = true;
    else total += own * line.qty;
  }
  if (!needsStoreFee) return total;
  return Number.isInteger(storeFeeCents) ? total + storeFeeCents / 100 : null;
}

/* ---------- Emails ---------- */
export function openEmail(subject, body) {
  location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function emailPriceQuestion(p) {
  openEmail(`Price enquiry: ${p.name}`,
    `Hello Bay & Bloor Designers,\n\nCould you please tell me the price and available sizes for this item?\n\n${p.name} (item ${itemNumber(p)})\n\nMy size:\nName:\nPhone:\n`);
}
