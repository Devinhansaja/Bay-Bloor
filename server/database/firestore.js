// Firebase Firestore connection using firebase-admin.
const fs = require("node:fs");
const crypto = require("node:crypto");
const { applicationDefault, cert, getApps, initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

function parseServiceAccountJson(raw) {
  let text = String(raw || "").trim();
  if ((text.startsWith("'") && text.endsWith("'")) || (text.startsWith("\"") && text.endsWith("\""))) {
    text = text.slice(1, -1).trim();
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Handle multiline JSON pasted into Vercel env vars where newlines inside private_key were unescaped.
    parsed = JSON.parse(text.replace(/\r?\n/g, "\\n"));
  }
  if (typeof parsed.private_key === "string") {
    parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
  }
  return parsed;
}

function buildAppOptions(config) {
  if (config.FIREBASE_SERVICE_ACCOUNT_JSON) {
    const sa = parseServiceAccountJson(config.FIREBASE_SERVICE_ACCOUNT_JSON);
    return { credential: cert(sa), projectId: sa.project_id || config.FIREBASE_PROJECT_ID || undefined };
  }
  if (config.FIREBASE_PROJECT_ID && config.FIREBASE_CLIENT_EMAIL && config.FIREBASE_PRIVATE_KEY) {
    return {
      credential: cert({
        projectId: config.FIREBASE_PROJECT_ID,
        clientEmail: config.FIREBASE_CLIENT_EMAIL,
        privateKey: config.FIREBASE_PRIVATE_KEY,
      }),
      projectId: config.FIREBASE_PROJECT_ID,
    };
  }
  if (config.FIREBASE_SERVICE_ACCOUNT_PATH) {
    const raw = fs.readFileSync(config.FIREBASE_SERVICE_ACCOUNT_PATH, "utf8");
    const sa = parseServiceAccountJson(raw);
    return { credential: cert(sa), projectId: sa.project_id || config.FIREBASE_PROJECT_ID || undefined };
  }
  return { credential: applicationDefault(), projectId: config.FIREBASE_PROJECT_ID || undefined };
}

function open(config) {
  if (!getApps().length) {
    initializeApp(buildAppOptions(config));
  }
  const firestore = getFirestore();
  try {
    firestore.settings({ ignoreUndefinedProperties: true });
  } catch {
    // settings() can only be called once per Firestore instance
  }
  return firestore;
}

const CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
let certCache = { certs: null, expires: 0 };

async function googleCerts() {
  if (certCache.certs && certCache.expires > Date.now()) return certCache.certs;
  const r = await fetch(CERTS_URL, { signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw Object.assign(new Error(`Certs HTTP ${r.status}`), { code: "auth/certs-unavailable" });
  const certs = await r.json();
  const maxAge = Number(/max-age=(\d+)/.exec(r.headers.get("cache-control") || "")?.[1]) || 3600;
  certCache = { certs, expires: Date.now() + maxAge * 1000 };
  return certs;
}

const fail = (code, message) => Object.assign(new Error(message || code), { code });
const b64json = (part) => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));

// Verifies a Firebase ID token with Google's public certificates (no firebase-admin/auth needed).
async function verifyIdToken(idToken) {
  const parts = String(idToken || "").split(".");
  if (parts.length !== 3) throw fail("auth/argument-error", "Malformed token");
  let header, payload;
  try { header = b64json(parts[0]); payload = b64json(parts[1]); } catch { throw fail("auth/argument-error", "Malformed token"); }
  const projectId = getApps()[0]?.options?.projectId || process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;
  if (!projectId) throw fail("auth/no-project-id", "Project ID unknown");
  if (header.alg !== "RS256") throw fail("auth/argument-error", "Bad algorithm");
  const certs = await googleCerts();
  const cert = certs[header.kid];
  if (!cert) throw fail("auth/argument-error", "Unknown signing key");
  const ok = crypto.createVerify("RSA-SHA256").update(`${parts[0]}.${parts[1]}`).verify(cert, Buffer.from(parts[2], "base64url"));
  if (!ok) throw fail("auth/argument-error", "Bad signature");
  const now = Math.floor(Date.now() / 1000);
  if (payload.exp <= now - 5) throw fail("auth/id-token-expired", "Token expired");
  if (payload.iat > now + 300) throw fail("auth/argument-error", "Token issued in the future");
  if (payload.aud !== projectId) throw fail("auth/argument-error", "Wrong audience");
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) throw fail("auth/argument-error", "Wrong issuer");
  if (!payload.sub || typeof payload.sub !== "string") throw fail("auth/argument-error", "No subject");
  return { ...payload, uid: payload.sub };
}

module.exports = { open, verifyIdToken };
