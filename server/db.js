// Tables, settings and admin passwords. The SQL here works in both SQLite (this computer) and Postgres (online).
const crypto = require("node:crypto");
const { ADMIN_PASSWORD, CLOUD, DATA, DATABASE_READY, DATABASE_URL } = require("./config.js");
const { OLD_COLLECTIONS, STARTER_CATEGORIES, convertTags } = require("./category-seed.js");
const starterProducts = require("./starter-products.json");

let db = null; // stays empty online until a database is connected
if (DATABASE_READY) db = CLOUD ? require("./database/postgres.js").open(DATABASE_URL) : require("./database/sqlite.js").open(DATA);

// Raise this when the tables change, so the online database is updated too.
const VERSION = 7;
const TABLES = [
  `CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', price_cents INTEGER NOT NULL,
    photos TEXT NOT NULL DEFAULT '[]', sizes TEXT NOT NULL DEFAULT '[]', tags TEXT NOT NULL DEFAULT '[]',
    rating INTEGER, reviews INTEGER, in_stock INTEGER NOT NULL DEFAULT 1, visible INTEGER NOT NULL DEFAULT 1,
    sort INTEGER NOT NULL DEFAULT 0, tag_no TEXT NOT NULL DEFAULT '', colours TEXT NOT NULL DEFAULT '[]',
    qty INTEGER, shipping_cents INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY, created_at BIGINT NOT NULL, paid_at BIGINT,
    payment TEXT NOT NULL DEFAULT 'pending', status TEXT NOT NULL DEFAULT 'new',
    session_id TEXT UNIQUE, payment_intent TEXT, live INTEGER NOT NULL DEFAULT 0,
    subtotal INTEGER NOT NULL, shipping INTEGER, tax INTEGER, total INTEGER,
    name TEXT, email TEXT, phone TEXT, address TEXT, note TEXT NOT NULL DEFAULT '', items TEXT NOT NULL,
    stock_short INTEGER NOT NULL DEFAULT 0, method TEXT NOT NULL DEFAULT 'card'
  )`,
  "CREATE INDEX IF NOT EXISTS orders_intent ON orders (payment_intent)",
  "CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, expires BIGINT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS limits (id TEXT PRIMARY KEY, used INTEGER NOT NULL, resets_at BIGINT NOT NULL)",
  // Main categories have parent ''. Sub categories name their main category.
  `CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, parent TEXT NOT NULL DEFAULT '', photo TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0
  )`,
  // Offers and events. Dates are text such as 2026-12-24; empty means no limit.
  `CREATE TABLE IF NOT EXISTS promos (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, details TEXT NOT NULL DEFAULT '',
    starts TEXT NOT NULL DEFAULT '', ends TEXT NOT NULL DEFAULT '', photo TEXT NOT NULL DEFAULT '',
    link TEXT NOT NULL DEFAULT '', button TEXT NOT NULL DEFAULT '', visible INTEGER NOT NULL DEFAULT 1, created_at BIGINT NOT NULL,
    products TEXT NOT NULL DEFAULT '[]'
  )`,
  // Gallery photos: shown on the home page and the Gallery page, not for sale.
  `CREATE TABLE IF NOT EXISTS gallery (
    id TEXT PRIMARY KEY, photo TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', details TEXT NOT NULL DEFAULT '',
    visible INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0, created_at BIGINT NOT NULL
  )`,
];
// Columns that stores made with the first version don't have. qty empty: stock isn't counted.
// shipping_cents empty: the store's delivery fee is used.
const ADDED_COLUMNS = [
  ["products", "tag_no", "TEXT NOT NULL DEFAULT ''"],
  ["products", "colours", "TEXT NOT NULL DEFAULT '[]'"],
  ["products", "qty", "INTEGER"],
  ["products", "shipping_cents", "INTEGER"],
  ["orders", "stock_short", "INTEGER NOT NULL DEFAULT 0"],
  // How the customer pays: card (Stripe), etransfer, paypal or later
  ["orders", "method", "TEXT NOT NULL DEFAULT 'card'"],
  // The price before a price drop, shown crossed out. Empty: only the price is shown.
  ["products", "was_cents", "INTEGER"],
  // The products an offer is for, as a list of product ids
  ["promos", "products", "TEXT NOT NULL DEFAULT '[]'"],
];

/* ---------- Settings ---------- */
async function getSettings(from = db) {
  return Object.fromEntries((await from.all("SELECT key, value FROM settings")).map((row) => [row.key, JSON.parse(row.value)]));
}
const setSetting = (key, value, to = db) =>
  to.run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", key, JSON.stringify(value));

/* ---------- Changes the store asked for, made once ---------- */
// Version 7 (December 2026): the category is called "Ballroom Dancing Costumes", not just "Ballroom",
// and the black dance dress belongs with the dancing costumes, not with yoga wear.
async function storeChanges7(t) {
  await t.run("UPDATE categories SET name = ? WHERE id = ? AND name = ?", "Ballroom Dancing Costumes", "women-ballroom", "Ballroom");
  const dress = await t.one("SELECT tags FROM products WHERE id = ?", "nba7f130b");
  const ballroom = await t.one("SELECT id FROM categories WHERE id = ?", "women-ballroom");
  if (!dress || !ballroom) return;
  const tags = JSON.parse(dress.tags);
  if (!tags.includes("women-yoga")) return;
  const moved = [...new Set(tags.map((tag) => (tag === "women-yoga" ? "women-ballroom" : tag)))];
  await t.run("UPDATE products SET tags = ? WHERE id = ?", JSON.stringify(moved), "nba7f130b");
}

/* ---------- First start ---------- */
async function addStarterProducts(t) {
  for (const [i, p] of starterProducts.entries()) {
    await t.run(`INSERT INTO products (id, name, description, price_cents, photos, sizes, tags, rating, reviews, sort, tag_no, colours)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`,
    p.id, p.name, p.desc, Math.round(p.price * 100), JSON.stringify(p.photos), JSON.stringify(p.sizes), JSON.stringify(p.tags),
    p.rating ?? null, p.reviews ?? null, i, p.tagNo || "", JSON.stringify(p.colours || []));
  }
}

/** Adds the first main and sub categories, and moves products and offer buttons onto them. Runs once. */
async function addStarterCategories(t) {
  for (const [i, c] of STARTER_CATEGORIES.entries()) {
    await t.run("INSERT INTO categories (id, name, parent, photo, sort) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING", c.id, c.name, c.parent, c.photo, i);
  }
  for (const p of await t.all("SELECT id, tags FROM products")) {
    await t.run("UPDATE products SET tags = ? WHERE id = ?", JSON.stringify(convertTags(JSON.parse(p.tags))), p.id);
  }
  for (const [old, now] of Object.entries(OLD_COLLECTIONS)) {
    await t.run("UPDATE promos SET link = ? WHERE link = ?", `collection:${now}`, `collection:${old}`);
  }
  await setSetting("categories_seeded", true, t);
}

async function prepare() {
  if (CLOUD) {
    const { found } = await db.one("SELECT to_regclass('settings')::text AS found");
    if (found && (await getSettings()).version === VERSION) return;
  }
  await db.transaction(async (t) => {
    // If several copies of the online server start together, they take turns.
    if (CLOUD) await t.one("SELECT pg_advisory_xact_lock(20261201)");
    for (const sql of TABLES) await t.run(sql);
    if (CLOUD) {
      for (const [table, column, type] of ADDED_COLUMNS) await t.run(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${column} ${type}`);
    } else {
      for (const [table, column, type] of ADDED_COLUMNS) {
        const columns = await t.all(`PRAGMA table_info(${table})`);
        if (!columns.some((c) => c.name === column)) await t.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
      }
    }
    const { seeded, version } = await getSettings(t);
    if (!seeded) {
      await addStarterProducts(t);
      await setSetting("seeded", true, t);
    }
    if (!(await getSettings(t)).categories_seeded) await addStarterCategories(t);
    if ((version ?? 0) < 7) await storeChanges7(t);
    if (version !== VERSION) await setSetting("version", VERSION, t);
  });
}

let preparing = null;
/** Makes sure the tables exist. If it fails, the next request tries again. */
function ready() {
  preparing ??= prepare().catch((e) => { preparing = null; throw e; });
  return preparing;
}

/* ---------- Admin password ---------- */
const MIN_PASSWORD = 10;
const scrypt = (password, salt) => new Promise((resolve, reject) => {
  crypto.scrypt(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (err, key) => (err ? reject(err) : resolve(key)));
});
const sha256 = (text) => crypto.createHash("sha256").update(text).digest();

async function setPassword(password) {
  await ready();
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt);
  await db.transaction(async (t) => {
    await setSetting("admin_password", { salt: salt.toString("hex"), hash: hash.toString("hex") }, t);
    await t.run("DELETE FROM sessions"); // sign out everywhere
  });
}

async function hasPassword() {
  if (CLOUD) return ADMIN_PASSWORD.length >= MIN_PASSWORD;
  await ready();
  return Boolean((await getSettings()).admin_password);
}

async function checkPassword(password) {
  if (CLOUD) return ADMIN_PASSWORD.length >= MIN_PASSWORD && crypto.timingSafeEqual(sha256(password), sha256(ADMIN_PASSWORD));
  const saved = (await getSettings()).admin_password;
  const hash = await scrypt(password, saved ? Buffer.from(saved.salt, "hex") : Buffer.alloc(16));
  return Boolean(saved) && crypto.timingSafeEqual(hash, Buffer.from(saved.hash, "hex"));
}

// Only this hash of a sign-in is saved. Online, it includes the password, so changing the password signs everyone out.
const hashToken = (token) => crypto.createHmac("sha256", `bay-and-bloor:${ADMIN_PASSWORD}`).update(token).digest("hex");

/** The starter products with the new categories, for the online shop before a database is connected. */
const starterShopProducts = starterProducts.map((p) => ({ ...p, tags: convertTags(p.tags) }));

module.exports = { db, ready, starterProducts: starterShopProducts, getSettings, setSetting, setPassword, hasPassword, checkPassword, hashToken, MIN_PASSWORD };
