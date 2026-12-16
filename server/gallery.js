// Gallery photos added in the admin panel. They show on the home page and the Gallery page, and are not for sale.
const crypto = require("node:crypto");
const { db } = require("./db.js");
const { STARTER_GALLERY } = require("./gallery-seed.js");
const { need } = require("./http.js");
const { isPhoto } = require("./photos.js");

const toPhoto = (r) => ({ id: r.id, photo: r.photo, title: r.title ?? "", details: r.details ?? "", visible: Boolean(r.visible) });
const bySortThenCreated = (a, b) => (a.sort ?? 0) - (b.sort ?? 0) || (a.created_at ?? 0) - (b.created_at ?? 0);

async function allGallery() {
  const snap = await db.collection("gallery").get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort(bySortThenCreated).map(toPhoto);
}

/** What the shop shows: the visible photos, in order. */
async function liveGallery(from = db) {
  if (!from) return STARTER_GALLERY;
  const snap = await db.collection("gallery").get();
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((r) => Boolean(r.visible))
    .sort(bySortThenCreated)
    .map(toPhoto)
    .map(({ visible, ...g }) => g);
}

/** Checks a gallery photo from the admin panel. */
function cleanGalleryPhoto(b) {
  const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const photo = text(b.photo, 300);
  need(photo && isPhoto(photo), "Please upload a photo.");
  return { photo, title: text(b.title, 80), details: text(b.details, 300), visible: b.visible !== false };
}

async function addGalleryPhoto(v) {
  const id = `g${crypto.randomBytes(4).toString("hex")}`;
  const snap = await db.collection("gallery").select("sort").get();
  let maxSort = 0;
  for (const doc of snap.docs) {
    const s = doc.data().sort;
    if (typeof s === "number" && s > maxSort) maxSort = s;
  }
  await db.collection("gallery").doc(id).set({ ...v, sort: maxSort + 1, created_at: Date.now() });
  return id;
}

async function updateGalleryPhoto(id, v) {
  const ref = db.collection("gallery").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return 0;
  await ref.update(v);
  return 1;
}

/** Swaps a photo with the one before or after it. */
async function moveGalleryPhoto(id, step) {
  need(step === -1 || step === 1, "Choose up or down.");
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(db.collection("gallery"));
    const list = snap.docs.map((d) => ({ id: d.id, ref: d.ref, ...d.data() })).sort(bySortThenCreated);
    const i = list.findIndex((g) => g.id === id);
    need(i >= 0, "Photo not found.", 404);
    if (!list[i + step]) return;
    [list[i], list[i + step]] = [list[i + step], list[i]];
    for (const [n, g] of list.entries()) tx.update(g.ref, { sort: n });
  });
}

async function deleteGalleryPhoto(id) {
  const ref = db.collection("gallery").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return 0;
  await ref.delete();
  return 1;
}

module.exports = { allGallery, liveGallery, cleanGalleryPhoto, addGalleryPhoto, updateGalleryPhoto, moveGalleryPhoto, deleteGalleryPhoto };
