// Builds the shop and admin pages, with their photos, for Vercel: npm run build:static
// Vercel runs the API separately, from api/index.mjs. Photos added in the admin panel are kept in Vercel Blob.
import { cp, mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const out = (path) => root(`dist-static/${path}`);

await build({ configFile: root("web/vite.config.mjs"), build: { outDir: root("dist-static") } });

await mkdir(out("images"), { recursive: true });
for (const item of ["logo.png", "products", "site"]) {
  await cp(root(`images/${item}`), out(`images/${item}`), { recursive: true });
}

const products = JSON.parse(await readFile(root("server/starter-products.json"), "utf8"));
const missing = [];
for (const photo of new Set(products.flatMap((p) => p.photos))) {
  await readFile(out(photo)).catch(() => missing.push(photo));
}
if (missing.length) throw new Error(`Missing product photos: ${missing.join(", ")}`);
console.log(`Added the photos for ${products.length} starter products.`);
