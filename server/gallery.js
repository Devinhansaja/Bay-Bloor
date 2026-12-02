// Gallery photos added in the admin panel. They show on the home page and the Gallery page, and are not for sale.
const crypto = require("node:crypto");
const { db } = require("./db.js");
const { need } = require("./http.js");
const { isPhoto } = require("./photos.js");

const toPhoto = (r) => ({ id: r.id, photo: r.photo, title: r.title, details: r.details, visible: Boolean(r.visible) });

const allGallery = async () => (await db.all("SELECT * FROM gallery ORDER BY sort, created_at")).map(toPhoto);

/** What the shop shows: the visible photos, in order. */
async function liveGallery() {
  if (!db) return [];
  return (await db.all("SELECT * FROM gallery WHERE visible = 1 ORDER BY sort, created_at")).map(toPhoto).map(({ visible, ...g }) => g);
}

/** Checks a gallery photo from the admin panel. */
function cleanGalleryPhoto(b) {
  const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const photo = text(b.photo, 300);
  need(photo && isPhoto(photo), "Please upload a photo.");
  return { photo, title: text(b.title, 80), details: text(b.details, 300), visible: b.visible === false ? 0 : 1 };
}

async function addGalleryPhoto(v) {
  const id = `g${crypto.randomBytes(4).toString("hex")}`;
  await db.run(`INSERT INTO gallery (id, photo, title, details, visible, sort, created_at)
    VALUES (?, ?, ?, ?, ?, (SELECT COALESCE(MAX(sort), 0) + 1 FROM gallery), ?)`, id, v.photo, v.title, v.details, v.visible, Date.now());
  return id;
}

const updateGalleryPhoto = (id, v) =>
  db.run("UPDATE gallery SET photo = ?, title = ?, details = ?, visible = ? WHERE id = ?", v.photo, v.title, v.details, v.visible, id);

/** Swaps a photo with the one before or after it. */
async function moveGalleryPhoto(id, step) {
  need(step === -1 || step === 1, "Choose up or down.");
  await db.transaction(async (t) => {
    const list = await t.all("SELECT id FROM gallery ORDER BY sort, created_at");
    const i = list.findIndex((g) => g.id === id);
    need(i >= 0, "Photo not found.", 404);
    if (!list[i + step]) return;
    [list[i], list[i + step]] = [list[i + step], list[i]];
    for (const [n, g] of list.entries()) await t.run("UPDATE gallery SET sort = ? WHERE id = ?", n, g.id);
  });
}

const deleteGalleryPhoto = (id) => db.run("DELETE FROM gallery WHERE id = ?", id);

module.exports = { allGallery, liveGallery, cleanGalleryPhoto, addGalleryPhoto, updateGalleryPhoto, moveGalleryPhoto, deleteGalleryPhoto };
