// Database, settings and admin password helpers. Uses only what ships with Node.
const { DatabaseSync } = require("node:sqlite");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const DATA = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, "data");
fs.mkdirSync(DATA, { recursive: true });

const db = new DatabaseSync(path.join(DATA, "store.db"));
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 4000;
  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', price_cents INTEGER NOT NULL,
    photos TEXT NOT NULL DEFAULT '[]', sizes TEXT NOT NULL DEFAULT '[]', tags TEXT NOT NULL DEFAULT '[]',
    rating INTEGER, reviews INTEGER, in_stock INTEGER NOT NULL DEFAULT 1, visible INTEGER NOT NULL DEFAULT 1,
    sort INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, paid_at INTEGER,
    payment TEXT NOT NULL DEFAULT 'pending', status TEXT NOT NULL DEFAULT 'new',
    session_id TEXT UNIQUE, payment_intent TEXT, live INTEGER NOT NULL DEFAULT 0,
    subtotal INTEGER NOT NULL, shipping INTEGER, tax INTEGER, total INTEGER,
    name TEXT, email TEXT, phone TEXT, address TEXT, note TEXT NOT NULL DEFAULT '', items TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS orders_intent ON orders (payment_intent);
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
`);

// Columns added after the first version. Existing stores get them on the next start.
for (const [table, column, type] of [
  ["products", "tag_no", "TEXT NOT NULL DEFAULT ''"],
  ["products", "colours", "TEXT NOT NULL DEFAULT '[]'"],
  ["products", "qty", "INTEGER"], // empty: stock isn't counted
  ["products", "shipping_cents", "INTEGER"], // empty: the store's delivery fee is used
  ["orders", "stock_short", "INTEGER NOT NULL DEFAULT 0"],
]) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
}

const getSetting = (key) => {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key);
  return row ? JSON.parse(row.value) : null;
};
const setSetting = (key, value) =>
  db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value")
    .run(key, JSON.stringify(value));

// First run only: copy the starter catalogue into the database.
if (!getSetting("seeded")) {
  const list = JSON.parse(fs.readFileSync(path.join(__dirname, "starter-products.json"), "utf8"));
  const add = db.prepare(`INSERT OR IGNORE INTO products (id, name, description, price_cents, photos, sizes, tags, rating, reviews, sort, tag_no, colours)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  db.exec("BEGIN");
  list.forEach((p, i) => add.run(p.id, p.name, p.desc, Math.round(p.price * 100), JSON.stringify(p.photos),
    JSON.stringify(p.sizes), JSON.stringify(p.tags), p.rating ?? null, p.reviews ?? null, i,
    p.tagNo || "", JSON.stringify(p.colours || [])));
  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('seeded', 'true')").run();
  db.exec("COMMIT");
}

const scrypt = (password, salt) => new Promise((resolve, reject) =>
  crypto.scrypt(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (err, key) => (err ? reject(err) : resolve(key))));

async function setPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt);
  setSetting("admin_password", { salt: salt.toString("hex"), hash: hash.toString("hex") });
  db.exec("DELETE FROM sessions"); // sign out everywhere
}

async function checkPassword(password) {
  const saved = getSetting("admin_password");
  const hash = await scrypt(password, saved ? Buffer.from(saved.salt, "hex") : Buffer.alloc(16));
  return Boolean(saved) && crypto.timingSafeEqual(hash, Buffer.from(saved.hash, "hex"));
}

module.exports = { db, ROOT, getSetting, setSetting, setPassword, checkPassword };
