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

function resolveServiceAccountPath() {
  const configured = process.env.FIREBASE_SERVICE_ACCOUNT_PATH || "";
  if (configured) {
    const resolved = path.isAbsolute(configured) ? configured : path.resolve(ROOT, configured);
    return fs.existsSync(resolved) ? resolved : "";
  }
  const fallback = path.join(ROOT, "firebase-service-account.json");
  return fs.existsSync(fallback) ? fallback : "";
}

const FIREBASE_SERVICE_ACCOUNT_PATH = PREVIEW ? "" : resolveServiceAccountPath();
const FIREBASE_SERVICE_ACCOUNT_JSON = PREVIEW ? "" : process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "";
const FIREBASE_PROJECT_ID = PREVIEW ? "" : process.env.FIREBASE_PROJECT_ID || "";
const FIREBASE_CLIENT_EMAIL = PREVIEW ? "" : process.env.FIREBASE_CLIENT_EMAIL || "";
const FIREBASE_PRIVATE_KEY = PREVIEW ? "" : (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n");
const GOOGLE_APPLICATION_CREDENTIALS = PREVIEW ? "" : process.env.GOOGLE_APPLICATION_CREDENTIALS || "";

const FIREBASE_READY = !PREVIEW && Boolean(
  FIREBASE_SERVICE_ACCOUNT_PATH
  || FIREBASE_SERVICE_ACCOUNT_JSON
  || (FIREBASE_PROJECT_ID && FIREBASE_CLIENT_EMAIL && FIREBASE_PRIVATE_KEY)
  || GOOGLE_APPLICATION_CREDENTIALS,
);

const MONERIS_STORE_ID = process.env.MONERIS_STORE_ID || "";
const MONERIS_MERCHANT_ID = process.env.MONERIS_MERCHANT_ID || "";
const MONERIS_API_TOKEN = process.env.MONERIS_API_TOKEN || "";
const MONERIS_CHECKOUT_ID = process.env.MONERIS_CHECKOUT_ID || "";
const MONERIS_ENV = process.env.MONERIS_ENV === "qa" ? "qa" : "prod";
const MONERIS_CONFIGURED = Boolean(MONERIS_STORE_ID || MONERIS_API_TOKEN || MONERIS_CHECKOUT_ID);
const MONERIS_READY = Boolean(MONERIS_STORE_ID && MONERIS_API_TOKEN);

const STRIPE_KEY = process.env.STRIPE_SECRET_KEY || "";
const STRIPE_HOOK = process.env.STRIPE_WEBHOOK_SECRET || "";
const LIVE = MONERIS_CONFIGURED ? MONERIS_ENV === "prod" : /^(sk|rk)_live_/.test(STRIPE_KEY);
// Only a local address may replace Stripe's API (used for automated tests).
const override = process.env.STRIPE_API_BASE || "";
const STRIPE_API = /^http:\/\/127\.0\.0\.1:\d+$/.test(override) && !LIVE ? override : "https://api.stripe.com";

const RESEND_API_KEY = process.env.RESEND_API_KEY || "";
const EMAIL_FROM = process.env.EMAIL_FROM || "Bay & Bloor Designers <onboarding@resend.dev>";
const ORDER_NOTIFY_EMAILS = (process.env.ORDER_NOTIFY_EMAIL || "info@bayandbloordesigners.com")
  .split(",").map((e) => e.trim()).filter(Boolean);

module.exports = {
  ROOT, CLOUD, STRIPE_KEY, STRIPE_HOOK, LIVE, STRIPE_API,
  RESEND_API_KEY, EMAIL_FROM, ORDER_NOTIFY_EMAILS,
  MONERIS_STORE_ID, MONERIS_MERCHANT_ID, MONERIS_API_TOKEN, MONERIS_CHECKOUT_ID, MONERIS_ENV, MONERIS_CONFIGURED, MONERIS_READY,
  FIREBASE_SERVICE_ACCOUNT_PATH, FIREBASE_SERVICE_ACCOUNT_JSON,
  FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY,
  GOOGLE_APPLICATION_CREDENTIALS, FIREBASE_READY,
  // On Vercel the admin password is an environment variable. On this computer, set-password.js saves it.
  ADMIN_PASSWORD: CLOUD ? process.env.ADMIN_PASSWORD || "" : "",
  ADMIN_EMAILS: new Set((process.env.ADMIN_EMAIL || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean)),
  BLOB_READY: CLOUD && !PREVIEW && Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN),
  // False until Firebase Firestore credentials are configured. The shop then shows the starter products.
  DATABASE_READY: FIREBASE_READY,
};
