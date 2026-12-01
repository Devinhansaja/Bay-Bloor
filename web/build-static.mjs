// Builds the shop for hosts that only serve files, such as Vercel: npm run build:static
// Products come from server/starter-products.json and customers order by email.
// The admin panel, stock counts and card payments need the Node server (npm start), so they aren't included.
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const out = (path) => root(`dist-static/${path}`);

await build({ configFile: root("web/vite.config.mjs"), build: { outDir: root("dist-static") } });

await mkdir(out("images"), { recursive: true });
for (const item of ["logo.png", "products", "site"]) {
  await cp(root(`images/${item}`), out(`images/${item}`), { recursive: true });
}

// vercel.json sends /api/products and /api/config to these two files.
const products = JSON.parse(await readFile(root("server/starter-products.json"), "utf8"));
await mkdir(out("shop-data"), { recursive: true });
await writeFile(out("shop-data/products.json"), JSON.stringify(products));
await writeFile(out("shop-data/config.json"), JSON.stringify({ payments: false, shipping: null, tax: false }));

await writeFile(out("admin.html"), `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>Admin — Bay &amp; Bloor Designers</title>
</head>
<body style="font-family: system-ui, sans-serif; text-align: center; padding: 20vh 24px">
  <img src="/images/logo.png" alt="" height="110">
  <h1>The admin panel isn't available here</h1>
  <p>It needs the store server, which doesn't run on this website.</p>
  <p><a href="/">Go to the shop</a></p>
</body>
</html>
`);

const missing = [];
for (const photo of new Set(products.flatMap((p) => p.photos))) {
  await readFile(out(photo)).catch(() => missing.push(photo));
}
if (missing.length) throw new Error(`Missing product photos: ${missing.join(", ")}`);
console.log(`Added ${products.length} products and their photos.`);
