// Settings from the environment. On this computer they come from the .env file.
// On Vercel they come from the project's environment variables.
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const CLOUD = process.env.STORE_CLOUD === "1"; // set by cloud.js, which is only used on Vercel

const envFile = path.join(ROOT, ".env");
if (!CLOUD && fs.existsSync(envFile)) process.loadEnvFile(envFile);

// Vercel's test ("preview") sites never use the real store's data.
const PREVIEW = CLOUD && process.env.VERCEL_ENV === "preview";
const DATABASE_URL = PREVIEW ? "" : process.env.DATABASE_URL || process.env.POSTGRES_URL || "";

const STRIPE_KEY = process.env.STRIPE_SECRET_KEY || "";
const STRIPE_HOOK = process.env.STRIPE_WEBHOOK_SECRET || "";
const LIVE = /^(sk|rk)_live_/.test(STRIPE_KEY);
// Only a local address may replace Stripe's API (used for automated tests).
const override = process.env.STRIPE_API_BASE || "";
const STRIPE_API = /^http:\/\/127\.0\.0\.1:\d+$/.test(override) && !LIVE ? override : "https://api.stripe.com";

module.exports = {
  ROOT, CLOUD, DATABASE_URL, STRIPE_KEY, STRIPE_HOOK, LIVE, STRIPE_API,
  DATA: process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, "data"),
  // On Vercel the admin password is an environment variable. On this computer, set-password.js saves it.
  ADMIN_PASSWORD: CLOUD ? process.env.ADMIN_PASSWORD || "" : "",
  BLOB_READY: CLOUD && !PREVIEW && Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN),
  // False on Vercel until a database is connected. The shop then shows the starter products.
  DATABASE_READY: !CLOUD || Boolean(DATABASE_URL),
};
