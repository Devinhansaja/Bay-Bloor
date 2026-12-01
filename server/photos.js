// Product photos added in the admin panel. They are saved in images/uploads on this computer, or in Vercel Blob online.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { BLOB_READY, CLOUD, ROOT } = require("./config.js");
const { HttpError, need } = require("./http.js");

const MAX_BYTES = 4 * 1024 * 1024; // Vercel accepts up to 4.5 MB. The admin panel makes photos smaller first.
const TYPES = [
  ["jpg", "image/jpeg", (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ["png", "image/png", (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
  ["webp", "image/webp", (b) => b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP"],
];

const LOCAL = /^images\/(products|uploads|site)\/[\w-]+\.(jpg|png|webp)$/;
const ONLINE = /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/uploads\/[0-9a-f]{24}\.(jpg|png|webp)$/;
const isPhoto = (p) => typeof p === "string" && (LOCAL.test(p) || (CLOUD && ONLINE.test(p)));

/** Saves a photo and returns its path, or its web address when it's in Vercel Blob. */
async function savePhoto(bytes) {
  // The contents decide the type, not the file name.
  const [extension, contentType] = TYPES.find(([, , matches]) => matches(bytes)) || [];
  need(extension, "Please choose a JPG, PNG or WebP photo.", 415);
  const name = `${crypto.randomBytes(12).toString("hex")}.${extension}`;

  if (!CLOUD) {
    const folder = path.join(ROOT, "images", "uploads");
    await fs.promises.mkdir(folder, { recursive: true });
    await fs.promises.writeFile(path.join(folder, name), bytes, { flag: "wx" });
    return `images/uploads/${name}`;
  }

  need(BLOB_READY, "Photo storage isn't connected yet. Connect a public Blob store in Vercel, then redeploy.", 503);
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

module.exports = { MAX_BYTES, isPhoto, savePhoto };
