// Bay & Bloor store server: shop pages, Stripe Checkout and the admin API. No packages to install.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ENV_FILE = path.join(__dirname, "..", ".env");
if (fs.existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);
const { db, ROOT, getSetting, setSetting, checkPassword } = require("./db.js");

const portArg = process.argv.indexOf("--port");
const PORT = Number(portArg > 0 ? process.argv[portArg + 1] : process.env.PORT) || 3000;
const HOST = process.env.HOST || "127.0.0.1";
const PUBLIC_URL = (process.env.PUBLIC_URL || `http://localhost:${PORT}`).replace(/\/+$/, "");
const HTTPS = PUBLIC_URL.startsWith("https://");
const ORIGINS = new Set([new URL(PUBLIC_URL).origin]);
if (!process.env.PUBLIC_URL) ORIGINS.add(`http://127.0.0.1:${PORT}`);

const STRIPE_KEY = process.env.STRIPE_SECRET_KEY || "";
const STRIPE_HOOK = process.env.STRIPE_WEBHOOK_SECRET || "";
const LIVE = /^(sk|rk)_live_/.test(STRIPE_KEY);
// Only a local address may replace Stripe's API (used for automated tests).
const override = process.env.STRIPE_API_BASE || "";
const STRIPE_API = /^http:\/\/127\.0\.0\.1:\d+$/.test(override) && !LIVE ? override : "https://api.stripe.com";

const CATEGORIES = ["featured", "women", "men", "yoga", "batik", "business", "casual", "ballroom"];
const STATUSES = ["new", "processing", "shipped", "completed", "cancelled"];
const COOKIE = "bb_admin";
const SESSION_MS = 12 * 60 * 60 * 1000;

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const need = (ok, message, status = 400) => { if (!ok) throw new HttpError(status, message); };

/* ---------- Request helpers ---------- */
function send(res, status, body, headers = {}) {
  const json = typeof body !== "string" && !Buffer.isBuffer(body);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers });
  res.end(json ? JSON.stringify(body) : body);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, "That file or request is too large.")); req.pause(); } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function readJson(req) {
  need((req.headers["content-type"] || "").startsWith("application/json"), "Expected JSON.", 415);
  let data;
  try { data = JSON.parse((await readBody(req, 200_000)).toString("utf8")); } catch (e) { if (e instanceof HttpError) throw e; }
  need(data && typeof data === "object" && !Array.isArray(data), "Invalid request.");
  return data;
}

const sameOrigin = (req) => need(ORIGINS.has(req.headers.origin), "Request blocked: wrong website address. Check PUBLIC_URL.", 403);

function clientIp(req) {
  // Set TRUST_PROXY=1 only when your host puts exactly one proxy in front of this server.
  if (process.env.TRUST_PROXY === "1") {
    const last = String(req.headers["x-forwarded-for"] || "").split(",").pop().trim();
    if (last) return last;
  }
  return req.socket.remoteAddress;
}

const hits = new Map();
function limit(name, req, max, ms) {
  const key = `${name}:${clientIp(req)}`;
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < ms);
  need(recent.length < max, "Too many attempts. Please wait a few minutes and try again.", 429);
  recent.push(now);
  hits.set(key, recent);
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of hits) if (now - v.at(-1) > 3_600_000) hits.delete(k);
  db.prepare("DELETE FROM sessions WHERE expires < ?").run(now);
}, 600_000).unref();

/* ---------- Products ---------- */
const MAX_PHOTOS = 5;
const toProduct = (r) => ({
  id: r.id, name: r.name, desc: r.description, price: r.price_cents / 100, photos: JSON.parse(r.photos),
  sizes: JSON.parse(r.sizes), tags: JSON.parse(r.tags), rating: r.rating, reviews: r.reviews,
  inStock: Boolean(r.in_stock), visible: Boolean(r.visible),
  tagNo: r.tag_no, colours: JSON.parse(r.colours), qty: r.qty, shipping: r.shipping_cents === null ? null : r.shipping_cents / 100,
});
// What shoppers get: the most they can order, not the full stock count.
const toShopProduct = (r) => {
  const { qty, visible, ...p } = toProduct(r);
  return { ...p, inStock: p.inStock && qty !== 0, max: Math.min(20, qty ?? 20) };
};

function cleanProduct(b, old = null) {
  const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const name = text(b.name, 120);
  need(name, "Please enter a product name.");
  // No price (saved as 0) shows "Contact us for price". Checkout refuses these products.
  const cents = b.price === "" || b.price === null ? 0 : Math.round(Number(b.price) * 100);
  need(Number.isSafeInteger(cents) && (cents === 0 || cents >= 50) && cents <= 10_000_000, "Enter a price from CAD 0.50 to CAD 100,000, or leave it empty.");
  const list = (v) => (Array.isArray(v) ? v : []);
  const photos = list(b.photos).filter((p) => typeof p === "string" && /^images\/(products|uploads|site)\/[\w-]+\.(jpg|png|webp)$/.test(p));
  need(photos.length, "Please add at least one photo.");
  // Older products may have more than 5 photos. They can keep those, but not add others.
  const before = old ? JSON.parse(old.photos) : [];
  need(photos.length <= MAX_PHOTOS || (photos.length <= before.length && photos.every((p) => before.includes(p))), `You can add up to ${MAX_PHOTOS} photos.`);
  const tagNo = text(b.tagNo, 40).replace(/^#\s*/, "");
  const same = tagNo && db.prepare("SELECT name FROM products WHERE tag_no = ? COLLATE NOCASE AND id <> ?").get(tagNo, old?.id ?? "");
  need(!same, `${same?.name} already uses this tag number.`);
  const empty = (v) => v === undefined || v === null || v === "";
  const qty = empty(b.qty) ? null : Number(b.qty);
  need(qty === null || (Number.isInteger(qty) && qty >= 0 && qty <= 100_000), "Enter a whole number for quantity, or leave it empty.");
  const shipping = empty(b.shipping) ? null : Math.round(Number(b.shipping) * 100);
  need(shipping === null || (Number.isSafeInteger(shipping) && shipping >= 0 && shipping <= 100_000), "Enter a shipping cost from CAD 0 to CAD 1,000, or leave it empty.");
  const options = (v) => JSON.stringify([...new Set(list(v).map((s) => text(s, 40)).filter(Boolean))].slice(0, 20));
  return {
    name, desc: text(b.desc, 1000), cents, photos: JSON.stringify(photos),
    tagNo, shipping, colours: options(b.colours), sizes: options(b.sizes),
    // Left out when it wasn't edited, so saving a product can't undo a sale made meanwhile.
    qty: old && b.qty === undefined ? old.qty : qty,
    tags: JSON.stringify(CATEGORIES.filter((c) => list(b.tags).includes(c))),
    inStock: b.inStock === false ? 0 : 1, visible: b.visible === false ? 0 : 1,
  };
}

/* ---------- Stripe ---------- */
async function stripe(method, route, params, idempotencyKey) {
  const headers = { Authorization: `Bearer ${STRIPE_KEY}`, "Stripe-Version": "2024-11-20.acacia" };
  if (params) headers["Content-Type"] = "application/x-www-form-urlencoded";
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const r = await fetch(STRIPE_API + route, {
    method, headers, body: params ? new URLSearchParams(params) : undefined, signal: AbortSignal.timeout(20_000),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Stripe ${r.status}: ${data.error?.code || data.error?.type || "unknown error"}`);
  return data;
}

function paymentChecklist() {
  const shipping = getSetting("shipping_cents");
  const tax = getSetting("tax_mode");
  return [
    { ok: /^(sk|rk)_(test|live)_/.test(STRIPE_KEY), text: "Stripe secret key added to the .env file" },
    { ok: Boolean(STRIPE_HOOK) || (Boolean(STRIPE_KEY) && !LIVE), text: "Stripe webhook secret added (required for real payments)" },
    { ok: HTTPS || !LIVE, text: "Secure https:// web address (required for real payments)" },
    { ok: Number.isInteger(shipping), text: "Delivery fee saved below" },
    { ok: tax === "none" || tax === "stripe", text: "Tax option saved below" },
    { ok: getSetting("payments_on") === true, text: "Online payments switched on below" },
  ];
}
const paymentsReady = () => paymentChecklist().every((c) => c.ok);

async function createCheckout(req, res) {
  sameOrigin(req);
  limit("checkout", req, 20, 10 * 60_000);
  need(paymentsReady(), "Online payment isn't available right now. Please contact us to order.", 503);
  const body = await readJson(req);
  need(Array.isArray(body.items) && body.items.length > 0 && body.items.length <= 50, "Your bag is empty.");
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";

  // Names and prices always come from the database, never from the browser.
  let subtotal = 0, needsNote = false, ownShipping = 0, storeShipping = false;
  const wanted = new Map();
  const items = body.items.map((line) => {
    const row = line && typeof line.id === "string" ? db.prepare("SELECT * FROM products WHERE id = ? AND visible = 1").get(line.id) : null;
    need(row, "An item in your bag is no longer available. Please refresh the page.", 409);
    need(row.price_cents > 0, `Please contact us for the price of ${row.name}.`, 409);
    need(row.in_stock, `${row.name} is sold out. Please remove it from your bag.`, 409);
    need(Number.isInteger(line.qty) && line.qty >= 1 && line.qty <= 20, "Please choose a quantity from 1 to 20.");
    // Stock is for the whole product, across all its sizes and colours.
    wanted.set(row.id, (wanted.get(row.id) || 0) + line.qty);
    need(row.qty !== 0, `${row.name} is sold out. Please remove it from your bag.`, 409);
    need(row.qty === null || wanted.get(row.id) <= row.qty, `Only ${row.qty} of ${row.name} left. Please change the quantity in your bag.`, 409);
    const sizes = JSON.parse(row.sizes);
    const colours = JSON.parse(row.colours);
    const colour = colours.length === 1 ? colours[0] : line.colour;
    need(!colours.length || colours.includes(colour), `Please choose a colour for ${row.name} again.`, 409);
    if (row.shipping_cents === null) storeShipping = true;
    else ownShipping += row.shipping_cents * line.qty;
    if (!sizes.length) needsNote = true;
    else need(sizes.includes(line.size), `Please choose a size for ${row.name} again.`, 409);
    subtotal += row.price_cents * line.qty;
    return { id: row.id, name: row.name, size: sizes.length ? line.size : "See note", qty: line.qty, price: row.price_cents,
      colour: colours.length ? colour : "", tagNo: row.tag_no };
  });
  need(!needsNote || note.length >= 2, "Please tell us your preferred size and colour.");

  // Items with their own shipping cost pay it for each piece. The store's fee is added once for the other items.
  const shipping = ownShipping + (storeShipping ? getSetting("shipping_cents") : 0);
  const id = `BB-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
  db.prepare("INSERT INTO orders (id, created_at, subtotal, note, items, live) VALUES (?, ?, ?, ?, ?, ?)")
    .run(id, Date.now(), subtotal, note, JSON.stringify(items), LIVE ? 1 : 0);

  const tax = getSetting("tax_mode") === "stripe";
  const params = {
    "adaptive_pricing[enabled]": "false", // always show and charge CAD, whatever the Stripe Dashboard setting
    mode: "payment", client_reference_id: id, "metadata[order_id]": id, "payment_intent_data[metadata][order_id]": id,
    success_url: `${PUBLIC_URL}/?order=success&session_id={CHECKOUT_SESSION_ID}`, cancel_url: `${PUBLIC_URL}/?order=cancelled`,
    "shipping_address_collection[allowed_countries][0]": "CA", "phone_number_collection[enabled]": "true",
    "shipping_options[0][shipping_rate_data][type]": "fixed_amount",
    "shipping_options[0][shipping_rate_data][display_name]": "Delivery",
    "shipping_options[0][shipping_rate_data][fixed_amount][amount]": shipping,
    "shipping_options[0][shipping_rate_data][fixed_amount][currency]": "cad",
  };
  if (tax) {
    params["automatic_tax[enabled]"] = "true";
    params["shipping_options[0][shipping_rate_data][tax_behavior]"] = "exclusive";
  }
  items.forEach((it, i) => {
    const k = `line_items[${i}]`;
    params[`${k}[quantity]`] = it.qty;
    params[`${k}[price_data][currency]`] = "cad";
    params[`${k}[price_data][unit_amount]`] = it.price;
    params[`${k}[price_data][product_data][name]`] = `${it.name} (Size: ${it.size}${it.colour ? `, ${it.colour}` : ""})`;
    if (tax) params[`${k}[price_data][tax_behavior]`] = "exclusive";
  });

  try {
    const session = await stripe("POST", "/v1/checkout/sessions", params, id);
    need(typeof session.url === "string" && session.id, "Payment could not be started.", 502);
    db.prepare("UPDATE orders SET session_id = ? WHERE id = ?").run(session.id, id);
    send(res, 200, { url: session.url });
  } catch (e) {
    console.error(`Order ${id}: ${e.message}`);
    db.prepare("UPDATE orders SET payment = 'failed' WHERE id = ? AND payment = 'pending'").run(id);
    throw new HttpError(502, "Payment could not be started. You have not been charged. Please try again.");
  }
}

// Ask Stripe for the real state of a checkout and record it. Safe to call many times.
async function syncSession(sessionId) {
  const order = db.prepare("SELECT * FROM orders WHERE session_id = ?").get(sessionId);
  if (!order) return null;
  if (order.payment === "paid" || order.payment.endsWith("refunded")) return order;
  const s = await stripe("GET", `/v1/checkout/sessions/${encodeURIComponent(sessionId)}`);
  if (s.id !== sessionId || s.client_reference_id !== order.id || s.currency !== "cad" || s.amount_subtotal !== order.subtotal) {
    console.error(`Order ${order.id}: Stripe details do not match, not marked as paid.`);
    return order;
  }
  if (s.payment_status === "paid") {
    const ship = s.shipping_details || {};
    const who = s.customer_details || {};
    db.exec("BEGIN IMMEDIATE");
    try {
    const paid = db.prepare(`UPDATE orders SET payment = 'paid', paid_at = ?, payment_intent = ?, shipping = ?, tax = ?, total = ?,
      name = ?, email = ?, phone = ?, address = ? WHERE id = ? AND payment NOT IN ('paid', 'refunded', 'part_refunded')`)
      .run(Date.now(), typeof s.payment_intent === "string" ? s.payment_intent : null, s.total_details?.amount_shipping ?? 0,
        s.total_details?.amount_tax ?? 0, s.amount_total, ship.name || who.name || "", who.email || "", who.phone || "",
        JSON.stringify(ship.address || who.address || {}), order.id);
    // Take the items out of stock once, when the order first becomes paid.
    if (paid.changes) {
      for (const it of JSON.parse(order.items)) {
        const left = db.prepare("SELECT qty FROM products WHERE id = ?").get(it.id)?.qty ?? null;
        if (left === null) continue;
        if (left < it.qty) db.prepare("UPDATE orders SET stock_short = 1 WHERE id = ?").run(order.id);
        db.prepare("UPDATE products SET qty = ? WHERE id = ?").run(Math.max(0, left - it.qty), it.id);
      }
    }
    db.exec("COMMIT");
    } catch (e) { db.exec("ROLLBACK"); throw e; }
  } else if (s.status === "expired") {
    db.prepare("UPDATE orders SET payment = 'expired' WHERE id = ? AND payment IN ('pending', 'failed')").run(order.id);
  }
  return db.prepare("SELECT * FROM orders WHERE id = ?").get(order.id);
}

function verifyWebhook(raw, header) {
  const parts = String(header || "").split(",").map((p) => p.split("="));
  const time = parts.find(([k]) => k === "t")?.[1];
  need(STRIPE_HOOK && time && Math.abs(Date.now() / 1000 - Number(time)) < 300, "Invalid signature.");
  const expected = crypto.createHmac("sha256", STRIPE_HOOK).update(`${time}.`).update(raw).digest();
  const match = parts.some(([k, v]) => {
    const given = k === "v1" ? Buffer.from(v || "", "hex") : Buffer.alloc(0);
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
  });
  need(match, "Invalid signature.");
}

async function webhook(req, res) {
  const raw = await readBody(req, 1_000_000);
  verifyWebhook(raw, req.headers["stripe-signature"]);
  let event;
  try { event = JSON.parse(raw.toString("utf8")); } catch { throw new HttpError(400, "Invalid event."); }
  const object = event?.data?.object || {};
  if (String(event.type).startsWith("checkout.session.")) {
    await syncSession(object.id);
    if (event.type === "checkout.session.async_payment_failed") {
      db.prepare("UPDATE orders SET payment = 'failed' WHERE session_id = ? AND payment = 'pending'").run(object.id);
    }
  } else if (event.type === "charge.refunded" && typeof object.payment_intent === "string") {
    const changed = db.prepare("UPDATE orders SET payment = ? WHERE payment_intent = ? AND payment IN ('paid', 'part_refunded')")
      .run(object.refunded ? "refunded" : "part_refunded", object.payment_intent);
    if (!changed.changes) console.error("Refund received for a payment that isn't recorded as paid here.");
  }
  send(res, 200, { received: true });
}

/* ---------- Admin ---------- */
const hashToken = (t) => crypto.createHash("sha256").update(t).digest("hex");
const getToken = (req) => String(req.headers.cookie || "").split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
const cookie = (value, age) => `${COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=${age}${HTTPS ? "; Secure" : ""}`;

function requireAdmin(req) {
  const token = getToken(req);
  need(token && db.prepare("SELECT 1 FROM sessions WHERE token_hash = ? AND expires > ?").get(hashToken(token), Date.now()), "Please sign in.", 401);
}

const IMAGE_TYPES = [
  ["jpg", (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ["png", (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
  ["webp", (b) => b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP"],
];

async function admin(req, res, route) {
  const { method } = req;
  if (method !== "GET") sameOrigin(req);

  if (route === "/login" && method === "POST") {
    limit("login", req, 8, 15 * 60_000);
    need(getSetting("admin_password"), "No admin password yet. Close the server and run start.bat to set one.", 403);
    const { password } = await readJson(req);
    need(typeof password === "string" && password.length <= 200 && (await checkPassword(password)), "Wrong password.", 401);
    const token = crypto.randomBytes(32).toString("base64url");
    db.prepare("INSERT INTO sessions VALUES (?, ?)").run(hashToken(token), Date.now() + SESSION_MS);
    return send(res, 200, { ok: true }, { "Set-Cookie": cookie(token, SESSION_MS / 1000) });
  }

  requireAdmin(req);

  if (route === "/logout" && method === "POST") {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(getToken(req)));
    return send(res, 200, { ok: true }, { "Set-Cookie": cookie("", 0) });
  }

  if (route === "/data" && method === "GET") {
    const orders = db.prepare("SELECT * FROM orders ORDER BY created_at DESC LIMIT 500").all()
      .map((o) => ({ ...o, items: JSON.parse(o.items), address: o.address ? JSON.parse(o.address) : {} }));
    const stats = db.prepare(`SELECT COUNT(*) AS paid, COALESCE(SUM(total), 0) AS revenue,
      COALESCE(SUM(status = 'new'), 0) AS fresh FROM orders WHERE payment = 'paid' AND live = ?`).get(LIVE ? 1 : 0);
    return send(res, 200, {
      orders, stats, maxPhotos: MAX_PHOTOS, categories: CATEGORIES, statuses: STATUSES,
      products: db.prepare("SELECT * FROM products ORDER BY sort, id").all().map(toProduct),
      settings: { shipping: getSetting("shipping_cents"), tax: getSetting("tax_mode"), on: getSetting("payments_on") === true },
      payments: { checklist: paymentChecklist(), ready: paymentsReady(), mode: STRIPE_KEY ? (LIVE ? "live" : "test") : "off" },
    });
  }

  if (route === "/settings" && method === "PUT") {
    const b = await readJson(req);
    const cents = b.shipping === "" || b.shipping === null ? NaN : Math.round(Number(b.shipping) * 100);
    need(Number.isSafeInteger(cents) && cents >= 0 && cents <= 100_000, "Enter a delivery fee from CAD 0 to CAD 1,000.");
    need(b.tax === "none" || b.tax === "stripe", "Choose a tax option.");
    setSetting("shipping_cents", cents);
    setSetting("tax_mode", b.tax);
    setSetting("payments_on", b.on === true);
    return send(res, 200, { ok: true });
  }

  if (route === "/upload" && method === "POST") {
    const bytes = await readBody(req, 8 * 1024 * 1024);
    const type = IMAGE_TYPES.find(([, test]) => test(bytes))?.[0];
    need(type, "Please choose a JPG, PNG or WebP photo.", 415);
    const name = `${crypto.randomBytes(12).toString("hex")}.${type}`;
    const folder = path.join(ROOT, "images", "uploads");
    await fs.promises.mkdir(folder, { recursive: true });
    await fs.promises.writeFile(path.join(folder, name), bytes, { flag: "wx" });
    return send(res, 200, { path: `images/uploads/${name}` });
  }

  const order = route.match(/^\/orders\/(BB-[0-9A-F]{10})$/);
  if (order && method === "PUT") {
    const { status } = await readJson(req);
    need(STATUSES.includes(status), "Unknown order status.");
    need(db.prepare("UPDATE orders SET status = ? WHERE id = ?").run(status, order[1]).changes, "Order not found.", 404);
    return send(res, 200, { ok: true });
  }

  if (route === "/products" && method === "POST") {
    const p = cleanProduct(await readJson(req));
    const id = `n${crypto.randomBytes(4).toString("hex")}`;
    db.prepare(`INSERT INTO products (id, name, description, price_cents, photos, sizes, tags, in_stock, visible, tag_no, colours, qty, shipping_cents, sort)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MIN(sort), 0) - 1 FROM products))`)
      .run(id, p.name, p.desc, p.cents, p.photos, p.sizes, p.tags, p.inStock, p.visible, p.tagNo, p.colours, p.qty, p.shipping);
    return send(res, 200, { id });
  }

  const product = route.match(/^\/products\/(\w{1,20})$/);
  if (product && method === "PUT") {
    const body = await readJson(req);
    const old = db.prepare("SELECT * FROM products WHERE id = ?").get(product[1]);
    need(old, "Product not found.", 404);
    const p = cleanProduct(body, old);
    db.prepare(`UPDATE products SET name = ?, description = ?, price_cents = ?, photos = ?, sizes = ?, tags = ?,
      in_stock = ?, visible = ?, tag_no = ?, colours = ?, qty = ?, shipping_cents = ? WHERE id = ?`)
      .run(p.name, p.desc, p.cents, p.photos, p.sizes, p.tags, p.inStock, p.visible, p.tagNo, p.colours, p.qty, p.shipping, product[1]);
    return send(res, 200, { ok: true });
  }
  if (product && method === "DELETE") {
    need(db.prepare("DELETE FROM products WHERE id = ?").run(product[1]).changes, "Product not found.", 404);
    return send(res, 200, { ok: true });
  }
  throw new HttpError(404, "Not found.");
}

/* ---------- Pages and files: only these can ever be opened ---------- */
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };
// The React pages that "npm run build" puts in the dist folder
const PAGES = { "/": "dist/index.html", "/index.html": "dist/index.html", "/admin": "dist/admin.html", "/theme-init.js": "dist/theme-init.js" };

async function serveFile(req, res, url) {
  const image = /^\/images\/(?:(?:products|uploads|site)\/)?[\w-]+\.(?:jpg|png|webp)$/.test(url);
  const asset = /^\/assets\/[\w-]+\.(?:js|css)$/.test(url); // built files: the name changes when the content does
  const name = Object.hasOwn(PAGES, url) ? PAGES[url] : asset ? `dist${url}` : image ? url.slice(1) : null;
  need(name, "Not found.", 404);
  const file = path.join(ROOT, name);
  const info = await fs.promises.stat(file).catch(() => null);
  need(info?.isFile(), "Not found.", 404);
  const etag = `"${info.size.toString(36)}-${Math.floor(info.mtimeMs).toString(36)}"`;
  const headers = { "Content-Type": TYPES[path.extname(name)], ETag: etag, "Cache-Control": asset ? "public, max-age=31536000, immutable" : image ? "public, max-age=3600" : "no-cache" };
  if (req.headers["if-none-match"] === etag) { res.writeHead(304, headers); return res.end(); }
  res.writeHead(200, { ...headers, "Content-Length": info.size });
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(file).on("error", () => res.destroy()).pipe(res);
}

async function handle(req, res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin");
  res.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  if (HTTPS) res.setHeader("Strict-Transport-Security", "max-age=15552000");

  const url = new URL(`http://localhost${req.url}`); // joined, so "//name" stays a path
  const route = url.pathname;
  const { method } = req;
  if (route.startsWith("/api/admin/")) return admin(req, res, route.slice(10));
  if (route === "/api/stripe/webhook" && method === "POST") return webhook(req, res);
  if (route === "/api/checkout" && method === "POST") return createCheckout(req, res);
  if (route === "/api/config" && method === "GET") return send(res, 200, { payments: paymentsReady(), shipping: getSetting("shipping_cents"), tax: getSetting("tax_mode") === "stripe" });
  if (route === "/api/order" && method === "GET") {
    limit("order", req, 30, 10 * 60_000);
    const sid = url.searchParams.get("session_id") || "";
    need(/^cs_[\w]{5,200}$/.test(sid), "Order not found.", 404);
    const order = await syncSession(sid);
    need(order, "Order not found.", 404);
    return send(res, 200, { id: order.id, payment: order.payment }); // no personal details here
  }
  need(method === "GET" || method === "HEAD", "Not found.", 404);
  if (route === "/api/products") {
    const list = db.prepare("SELECT * FROM products WHERE visible = 1 ORDER BY sort, id").all().map(toShopProduct);
    return send(res, 200, list);
  }
  return serveFile(req, res, route);
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => {
    if (!(e instanceof HttpError)) console.error(`${req.method} ${String(req.url).split("?")[0]}: ${e.message}`);
    if (res.headersSent) return res.destroy();
    if (e.status === 413) res.setHeader("Connection", "close");
    send(res, e.status || 500, { error: e instanceof HttpError ? e.message : "Something went wrong. Please try again." });
  });
});
server.requestTimeout = 60_000;
server.on("error", (e) => {
  console.error(e.code === "EADDRINUSE" ? `Port ${PORT} is already in use. The store may already be running.` : e.message);
  process.exit(1);
});
server.listen(PORT, HOST, () => {
  if (!fs.existsSync(path.join(ROOT, "dist", "index.html"))) console.log("\nThe pages aren't built yet. Run: npm install, then: npm run build");
  console.log(`\nShop:   ${PUBLIC_URL}\nAdmin:  ${PUBLIC_URL}/admin\nOnline payments: ${paymentsReady() ? `ON (${LIVE ? "real" : "test"} payments)` : "off, see Settings in the admin panel"}`);
  if (!getSetting("admin_password")) console.log("No admin password yet. Run: node server/set-password.js");
});
