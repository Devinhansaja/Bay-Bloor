// Firebase Firestore connection using firebase-admin.
const fs = require("node:fs");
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

async function verifyIdToken(idToken) {
  const { getAuth } = await import("firebase-admin/auth");
  const app = getApps()[0];
  return (app ? getAuth(app) : getAuth()).verifyIdToken(idToken);
}

module.exports = { open, verifyIdToken };
