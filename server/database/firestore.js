// Firebase Firestore connection using firebase-admin.
const fs = require("node:fs");
const { applicationDefault, cert, getApps, initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");

function parseServiceAccountJson(raw) {
  let text = String(raw || "").trim();
  if ((text.startsWith("'") && text.endsWith("'")) || (text.startsWith("\"") && text.endsWith("\""))) {
    text = text.slice(1, -1).trim();
  }
  const parsed = JSON.parse(text);
  if (typeof parsed.private_key === "string") {
    parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
  }
  return parsed;
}

function buildCredential(config) {
  if (config.FIREBASE_SERVICE_ACCOUNT_JSON) {
    return cert(parseServiceAccountJson(config.FIREBASE_SERVICE_ACCOUNT_JSON));
  }
  if (config.FIREBASE_PROJECT_ID && config.FIREBASE_CLIENT_EMAIL && config.FIREBASE_PRIVATE_KEY) {
    return cert({
      projectId: config.FIREBASE_PROJECT_ID,
      clientEmail: config.FIREBASE_CLIENT_EMAIL,
      privateKey: config.FIREBASE_PRIVATE_KEY,
    });
  }
  if (config.FIREBASE_SERVICE_ACCOUNT_PATH) {
    const raw = fs.readFileSync(config.FIREBASE_SERVICE_ACCOUNT_PATH, "utf8");
    return cert(parseServiceAccountJson(raw));
  }
  return applicationDefault();
}

function open(config) {
  if (!getApps().length) {
    initializeApp({ credential: buildCredential(config) });
  }
  const firestore = getFirestore();
  try {
    firestore.settings({ ignoreUndefinedProperties: true });
  } catch {
    // settings() can only be called once per Firestore instance
  }
  return firestore;
}

async function verifyIdToken(idToken) {
  try {
    return await getAuth().verifyIdToken(idToken, true);
  } catch (err) {
    if (err?.code === "auth/id-token-revoked" || err?.code === "auth/user-disabled") throw err;
    console.warn("verifyIdToken(checkRevoked) fallback:", err?.code || err?.message);
    return getAuth().verifyIdToken(idToken, false);
  }
}

module.exports = { open, verifyIdToken };
