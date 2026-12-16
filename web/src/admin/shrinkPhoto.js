const MAX_SIDE = 2000; // pixels
const toJpeg = (canvas, quality) => new Promise((done) => canvas.toBlob(done, "image/jpeg", quality));

/**
 * Makes a photo small enough to upload and load quickly. The photo is saved again as a JPG,
 * which also removes hidden details such as where it was taken.
 */
export async function shrinkPhoto(file, maxBytes) {
  let picture;
  try { picture = await createImageBitmap(file); } catch { throw new Error(`${file.name} couldn't be opened. Please use a JPG, PNG or WebP photo.`); }
  try {
    let side = MAX_SIDE;
    let quality = 0.86;
    for (let attempt = 0; attempt < 6; attempt++) {
      const scale = Math.min(1, side / Math.max(picture.width, picture.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(picture.width * scale));
      canvas.height = Math.max(1, Math.round(picture.height * scale));
      const context = canvas.getContext("2d");
      context.fillStyle = "#fff"; // JPG has no see-through areas
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.imageSmoothingQuality = "high";
      context.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const photo = await toJpeg(canvas, quality);
      if (photo && photo.size <= maxBytes) return photo;
      side *= 0.78;
      quality = Math.max(0.68, quality - 0.04);
    }
  } finally {
    picture.close();
  }
  throw new Error(`${file.name} couldn't be made small enough. Please try another photo.`);
}
