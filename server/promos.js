// Offers and events added in the admin panel. The shop shows each one between its start and end dates (Toronto time).
const crypto = require("node:crypto");
const { asArray, db } = require("./db.js");
const { need } = require("./http.js");
const { isPhoto } = require("./photos.js");
const { validTags } = require("./categories.js");

const KINDS = ["offer", "event"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Today in Toronto, as 2026-12-01. Dates in this form sort in time order. */
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date());

const toPromo = (r) => ({
  id: r.id, kind: r.kind, title: r.title, details: r.details ?? "", starts: r.starts ?? "", ends: r.ends ?? "",
  photo: r.photo ?? "", link: r.link ?? "", button: r.button ?? "", visible: Boolean(r.visible), products: asArray(r.products),
});

const byCreatedDesc = (a, b) => (b.created_at ?? 0) - (a.created_at ?? 0);

/** What the shop shows now: visible, already started and not yet ended. */
async function livePromos() {
  if (!db) return [];
  const now = today();
  const snap = await db.collection("promos").get();
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((r) => Boolean(r.visible) && (!r.starts || r.starts <= now) && (!r.ends || r.ends >= now))
    .sort(byCreatedDesc)
    .map(toPromo)
    .map(({ visible, ...p }) => p);
}

async function allPromos() {
  const snap = await db.collection("promos").get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byCreatedDesc).map(toPromo);
}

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
  else if (type === "product") {
    const exists = /^\w{1,20}$/.test(target) && (await db.collection("products").doc(target).get()).exists;
    need(exists, "Choose a product for the button.");
  } else need(link === "", "Choose where the button goes.");

  // The products the offer is for. They show with the offer in the shop.
  const products = [];
  for (const id of Array.isArray(b.products) ? b.products.slice(0, 60) : []) {
    const valid = typeof id === "string" && /^\w{1,20}$/.test(id) && (await db.collection("products").doc(id).get()).exists;
    need(valid, "One of the chosen items no longer exists. Please choose the items again.");
    if (!products.includes(id)) products.push(id);
  }

  return {
    products, kind: b.kind, title, details: text(b.details, 600), starts, ends, photo, link,
    button: link ? text(b.button, 30) : "", visible: b.visible !== false,
  };
}

async function addPromo(values) {
  const id = `p${crypto.randomBytes(4).toString("hex")}`;
  await db.collection("promos").doc(id).set({ ...values, created_at: Date.now() });
  return id;
}

async function updatePromo(id, v) {
  const ref = db.collection("promos").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return 0;
  await ref.update(v);
  return 1;
}

async function deletePromo(id) {
  const ref = db.collection("promos").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return 0;
  await ref.delete();
  return 1;
}

module.exports = { today, livePromos, allPromos, cleanPromo, addPromo, updatePromo, deletePromo };
