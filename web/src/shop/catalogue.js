import { money } from "../shared/format.js";

export { photoUrl } from "../shared/format.js";

export const EMAIL = "info@bayandbloordesigners.com";
export const PHONE = "+1 647-515-7589";
export const PHONE_LINK = "tel:+16475157589";
export const MAX_PER_PRODUCT = 20;
export const NO_SIZE = "To confirm"; // the product has no sizes listed, so the customer types one

/* ---------- Product helpers ---------- */
export const hasPrice = (p) => p.price > 0; // without a price, customers ask by email instead of buying
export const priceText = (p) => (hasPrice(p) ? money(p.price) : "Contact us for price");
export const photoOf = (p) => p.photos[0] || "images/logo.png";
export const coloursOf = (p) => p.colours || [];
export const maxOf = (p) => p.max ?? MAX_PER_PRODUCT; // the most one customer can order, from the stock count
export const itemNumber = (p) => p.tagNo || p.id;
export const inBag = (cart, id) => cart.reduce((n, line) => n + (line.id === id ? line.qty : 0), 0);

export const TITLES = {
  featured: ["Featured", "Featured Pieces"], all: ["Shop", "All Products"], women: ["Collection", "Women"],
  men: ["Collection", "Men"], yoga: ["Collection", "Fitness & Yoga Wear"], batik: ["Collection", "Batik Wear"],
  business: ["Collection", "Professional & Business Wear"], casual: ["Collection", "Casual Wear"],
  ballroom: ["Collection", "Ballroom Dancing Costumes"], wishlist: ["Saved", "Your Wishlist"],
};

export function findProducts(products, { filter, query, wishlist }) {
  const q = query.trim().toLowerCase();
  return products.filter((p) => {
    if (q) return `${p.name} #${p.tagNo || ""} ${coloursOf(p).join(" ")} ${p.desc} ${p.tags.join(" ")}`.toLowerCase().includes(q);
    if (filter === "all") return true;
    if (filter === "wishlist") return wishlist.includes(p.id);
    return p.tags.includes(filter);
  });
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
    if (p.sizes.length ? !p.sizes.includes(item.size) : item.size !== NO_SIZE) continue;
    if (!Number.isInteger(item.qty) || item.qty < 1) continue;
    const qty = Math.min(item.qty, maxOf(p) - inBag(cart, p.id));
    if (qty > 0) cart.push({ id: p.id, size: item.size, colour, qty });
  }
  return cart;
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

export function emailOrder(cart, byId, subtotal, note) {
  const lines = cart.map((line) => {
    const p = byId.get(line.id);
    return `${line.qty} x ${p.name} (item ${itemNumber(p)}) | Size: ${line.size}${line.colour ? ` | Colour: ${line.colour}` : ""} | ${money(p.price * line.qty)}`;
  });
  openEmail("Order request",
    `Hello Bay & Bloor Designers,\n\nI would like to order:\n\n${lines.join("\n")}\n\nSubtotal: ${money(subtotal)}\nNote: ${note}\n\nName:\nPhone:\nDelivery address:\n`);
}
