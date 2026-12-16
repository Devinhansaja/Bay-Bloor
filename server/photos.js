// Product, gallery, category and promo photos added in the admin panel.
// Saved in Vercel Blob when connected, otherwise stored directly in Firebase Firestore ("uploads" collection).
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { BLOB_READY, CLOUD, DATABASE_READY, ROOT } = require("./config.js");
const { db } = require("./db.js");
const { HttpError, need } = require("./http.js");

// Firestore documents have a 1 MiB limit; keep binary uploads safely under 850 KB when using Firestore.
const MAX_BYTES = BLOB_READY ? 4 * 1024 * 1024 : 850 * 1024;
const TYPES = [
  ["jpg", "image/jpeg", (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ["png", "image/png", (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
  ["webp", "image/webp", (b) => b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP"],
];

const LOCAL = /^images\/(products|uploads|site)\/[\w-]+\.(jpg|png|webp)$/;
const ONLINE = /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/uploads\/[0-9a-f]{24}\.(jpg|png|webp)$/;
const FIRESTORE_PHOTO = /^api\/photo\/[0-9a-f]{24}\.(jpg|png|webp)$/;
const PHOTO_ID = /^[0-9a-f]{24}\.(jpg|png|webp)$/;
const isPhoto = (p) => typeof p === "string" && (LOCAL.test(p) || ONLINE.test(p) || FIRESTORE_PHOTO.test(p));

/** Saves a photo and returns its path (or web address when stored in Vercel Blob). */
async function savePhoto(bytes) {
  // The contents decide the type, not the file name.
  const [extension, contentType] = TYPES.find(([, , matches]) => matches(bytes)) || [];
  need(extension, "Please choose a JPG, PNG or WebP photo.", 415);
  const name = `${crypto.randomBytes(12).toString("hex")}.${extension}`;

  if (BLOB_READY) {
    const { put } = require("@vercel/blob");
    let url;
    try {
      ({ url } = await put(`uploads/${name}`, bytes, { access: "public", contentType, cacheControlMaxAge: 31_536_000 }));
    } catch (e) {
      console.error(`Photo upload: ${e.message}`);
      throw new HttpError(502, "The photo couldn't be saved. Check that the Blob store in Vercel is set to Public.");
    }
    if (!isPhoto(url)) {
      console.error("Photo upload: unexpected Blob address.");
      throw new HttpError(502, "The photo couldn't be saved. Please try again.");
    }
    return url;
  }

  if (DATABASE_READY && db) {
    need(bytes.length <= MAX_BYTES, "That photo is too large. Please choose a smaller photo.", 413);
    try {
      await db.collection("uploads").doc(name).set({
        data: Buffer.from(bytes),
        contentType,
        created_at: Date.now(),
      });
    } catch (e) {
      console.error(`Firestore photo upload: ${e.message}`);
      throw new HttpError(502, "The photo couldn't be saved to Firebase. Please try again.");
    }
    return `api/photo/${name}`;
  }

  if (!CLOUD) {
    const folder = path.join(ROOT, "images", "uploads");
    await fs.promises.mkdir(folder, { recursive: true });
    await fs.promises.writeFile(path.join(folder, name), bytes, { flag: "wx" });
    return `images/uploads/${name}`;
  }

  throw new HttpError(503, "Photo storage isn't connected yet. Connect Firebase Firestore or Vercel Blob.");
}

/** Loads a photo saved in Firestore by its file id (e.g. "a1b2...jpg"). */
async function getPhoto(name) {
  if (!PHOTO_ID.test(name) || !db) return null;
  const snap = await db.collection("uploads").doc(name).get();
  if (!snap.exists) return null;
  const doc = snap.data();
  if (!doc?.data || !doc?.contentType) return null;
  const bytes = Buffer.isBuffer(doc.data) ? doc.data : Buffer.from(doc.data);
  return { bytes, contentType: doc.contentType };
}

module.exports = { MAX_BYTES, isPhoto, savePhoto, getPhoto };
