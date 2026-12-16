// The store server for this computer, or any host that runs Node all the time: shop pages, photos and the API.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { ADMIN_EMAILS, LIVE, ROOT } = require("./config.js");
const { handleApi } = require("./api.js");
const { getSettings, ready } = require("./db.js");
const { HttpError, TOO_LARGE, need } = require("./http.js");
const { paymentsReady } = require("./payments.js");

const portArg = process.argv.indexOf("--port");
const PORT = Number(portArg > 0 ? process.argv[portArg + 1] : process.env.PORT) || 3000;
const HOST = process.env.HOST || "127.0.0.1";
const PUBLIC_URL = (process.env.PUBLIC_URL || `http://localhost:${PORT}`).replace(/\/+$/, "");
const HTTPS = PUBLIC_URL.startsWith("https://");
const ORIGINS = new Set([new URL(PUBLIC_URL).origin]);
if (!process.env.PUBLIC_URL) ORIGINS.add(`http://127.0.0.1:${PORT}`);

/* ---------- Requests ---------- */
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, TOO_LARGE)); req.pause(); } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function clientIp(req) {
  // Set TRUST_PROXY=1 only when your host puts exactly one proxy in front of this server.
  if (process.env.TRUST_PROXY === "1") {
    const last = String(req.headers["x-forwarded-for"] || "").split(",").pop().trim();
    if (last) return last;
  }
  return req.socket.remoteAddress;
}

/* ---------- Pages and files: only these can ever be opened ---------- */
const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp",
};
// The React pages that "npm run build" puts in the dist folder
const PAGES = {
  "/": "dist/index.html", "/index.html": "dist/index.html", "/admin": "dist/admin.html",
  "/sign-in": "dist/sign-in.html", "/sign-up": "dist/sign-up.html", "/profile": "dist/profile.html", "/theme-init.js": "dist/theme-init.js",
};

async function serveFile(req, res, url) {
  need(req.method === "GET" || req.method === "HEAD", "Not found.", 404);
  const image = /^\/images\/(?:(?:products|uploads|site)\/)?[\w-]+\.(?:jpg|png|webp)$/.test(url);
  const asset = /^\/assets\/[\w-]+\.(?:js|css)$/.test(url); // built files: the name changes when the content does
  const name = Object.hasOwn(PAGES, url) ? PAGES[url] : asset ? `dist${url}` : image ? url.slice(1) : null;
  need(name, "Not found.", 404);
  const file = path.join(ROOT, name);
  const info = await fs.promises.stat(file).catch(() => null);
  need(info?.isFile(), "Not found.", 404);

  const etag = `"${info.size.toString(36)}-${Math.floor(info.mtimeMs).toString(36)}"`;
  const cache = asset ? "public, max-age=31536000, immutable" : image ? "public, max-age=3600" : "no-cache";
  const headers = { "Content-Type": TYPES[path.extname(name)], ETag: etag, "Cache-Control": cache };
  if (req.headers["if-none-match"] === etag) { res.writeHead(304, headers); return res.end(); }
  res.writeHead(200, { ...headers, "Content-Length": info.size });
  if (req.method === "HEAD") return res.end();
  return fs.createReadStream(file).on("error", () => res.destroy()).pipe(res);
}

async function handle(req, res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  res.setHeader("Referrer-Policy", "strict-origin");
  res.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self' https://www.googletagmanager.com https://apis.google.com https://*.firebaseapp.com https://gateway.moneris.com https://gatewayt.moneris.com; frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://gateway.moneris.com https://gatewayt.moneris.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https://*.public.blob.vercel-storage.com https://lh3.googleusercontent.com https://*.google-analytics.com https://*.googletagmanager.com https://gateway.moneris.com https://gatewayt.moneris.com; connect-src 'self' https://*.googleapis.com https://*.firebaseapp.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://*.firebaseio.com https://gateway.moneris.com https://gatewayt.moneris.com; object-src 'none'; base-uri 'none'; form-action 'self' https://gateway.moneris.com https://gatewayt.moneris.com; frame-ancestors 'none'");
  if (HTTPS) res.setHeader("Strict-Transport-Security", "max-age=15552000");

  const url = new URL(`http://localhost${req.url}`); // joined, so "//name" stays a path
  if (!url.pathname.startsWith("/api/")) return serveFile(req, res, url.pathname);

  const { status, headers, body } = await handleApi({
    method: req.method, route: url.pathname, query: url.searchParams,
    header: (name) => req.headers[name],
    readBody: (limit) => readBody(req, limit),
    ip: clientIp(req), https: HTTPS, isOwnSite: (origin) => ORIGINS.has(origin),
  });
  if (status === 413) res.setHeader("Connection", "close");
  res.writeHead(status, headers);
  return res.end(req.method === "HEAD" ? undefined : body);
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => {
    const expected = e instanceof HttpError;
    if (!expected) console.error(`${req.method} ${String(req.url).split("?")[0]}: ${e.message}`);
    if (res.headersSent) return res.destroy();
    res.writeHead(expected ? e.status : 500, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    return res.end(JSON.stringify({ error: expected ? e.message : "Something went wrong. Please try again." }));
  });
});
server.requestTimeout = 60_000;
server.on("error", (e) => {
  console.error(e.code === "EADDRINUSE" ? `Port ${PORT} is already in use. The store may already be running.` : e.message);
  process.exit(1);
});

async function start() {
  await ready();
  const payments = paymentsReady(await getSettings(), HTTPS) ? `ON (${LIVE ? "real" : "test"} payments)` : "off, see Settings in the admin panel";
  server.listen(PORT, HOST, () => {
    if (!fs.existsSync(path.join(ROOT, "dist", "index.html"))) console.log("\nThe pages aren't built yet. Run: npm install, then: npm run build");
    console.log(`\nShop:   ${PUBLIC_URL}\nAdmin:  ${PUBLIC_URL}/admin\nOnline payments: ${payments}`);
    if (!ADMIN_EMAILS.size) console.log("No ADMIN_EMAIL set yet. Add ADMIN_EMAIL=... in .env to enable admin login.");
  });
}
start().catch((e) => {
  console.error(`The store couldn't start: ${e.message}`);
  process.exit(1);
});
