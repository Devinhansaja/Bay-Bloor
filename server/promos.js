// Offers and events added in the admin panel. The shop shows each one between its start and end dates (Toronto time).
const crypto = require("node:crypto");
const { db } = require("./db.js");
const { need } = require("./http.js");
const { isPhoto } = require("./photos.js");
const { validTags } = require("./categories.js");

const KINDS = ["offer", "event"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Today in Toronto, as 2026-12-01. Dates in this form sort in time order. */
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date());

const toPromo = (r) => ({
  id: r.id, kind: r.kind, title: r.title, details: r.details, starts: r.starts, ends: r.ends,
  photo: r.photo, link: r.link, button: r.button, visible: Boolean(r.visible), products: JSON.parse(r.products || "[]"),
});

/** What the shop shows now: visible, already started and not yet ended. */
async function livePromos() {
  if (!db) return [];
  const now = today();
  const rows = await db.all(`SELECT * FROM promos WHERE visible = 1 AND (starts = '' OR starts <= ?) AND (ends = '' OR ends >= ?)
    ORDER BY created_at DESC`, now, now);
  return rows.map(toPromo).map(({ visible, ...p }) => p);
}

const allPromos = async () => (await db.all("SELECT * FROM promos ORDER BY created_at DESC")).map(toPromo);

function realDate(text) {
  if (text === "") return true;
  if (!DATE.test(text)) return false;
  const [y, m, d] = text.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Checks an offer or event from the admin panel. */
async function cleanPromo(b) {
  const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  need(KINDS.includes(b.kind), "Choose Offer or Event.");
  const title = text(b.title, 80);
  need(title, "Please enter a title.");
  const starts = text(b.starts, 10), ends = text(b.ends, 10);
  need(realDate(starts) && realDate(ends), "Please choose real dates.");
  need(!starts || !ends || ends >= starts, "The end date must be on or after the start date.");

  const photo = text(b.photo, 300);
  need(!photo || isPhoto(photo), "Please upload the photo again.");

  // The button opens a collection ("collection:women") or a product ("product:442"), or there's no button.
  const link = text(b.link, 40);
  const [type, target] = link.split(":");
  if (type === "collection") need(target === "all" || (await validTags()).has(target), "Choose a collection for the button.");
  else if (type === "product") need(/^\w{1,20}$/.test(target) && await db.one("SELECT id FROM products WHERE id = ?", target), "Choose a product for the button.");
  else need(link === "", "Choose where the button goes.");

  // The products the offer is for. They show with the offer in the shop.
  const products = [];
  for (const id of Array.isArray(b.products) ? b.products.slice(0, 60) : []) {
    need(typeof id === "string" && /^\w{1,20}$/.test(id) && await db.one("SELECT id FROM products WHERE id = ?", id), "One of the chosen items no longer exists. Please choose the items again.");
    if (!products.includes(id)) products.push(id);
  }

  return {
    products: JSON.stringify(products), kind: b.kind, title, details: text(b.details, 600), starts, ends, photo, link,
    button: link ? text(b.button, 30) : "", visible: b.visible === false ? 0 : 1,
  };
}

async function addPromo(values) {
  const id = `p${crypto.randomBytes(4).toString("hex")}`;
  await db.run(`INSERT INTO promos (id, kind, title, details, starts, ends, photo, link, button, visible, created_at, products)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, id, values.kind, values.title, values.details, values.starts, values.ends,
  values.photo, values.link, values.button, values.visible, Date.now(), values.products);
  return id;
}

const updatePromo = (id, v) => db.run(`UPDATE promos SET kind = ?, title = ?, details = ?, starts = ?, ends = ?, photo = ?, link = ?,
  button = ?, visible = ?, products = ? WHERE id = ?`, v.kind, v.title, v.details, v.starts, v.ends, v.photo, v.link, v.button, v.visible, v.products, id);

const deletePromo = (id) => db.run("DELETE FROM promos WHERE id = ?", id);

module.exports = { today, livePromos, allPromos, cleanPromo, addPromo, updatePromo, deletePromo };
