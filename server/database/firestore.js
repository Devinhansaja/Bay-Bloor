// Firebase Firestore connection using firebase-admin.
const fs = require("node:fs");
const { applicationDefault, cert, getApps, initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

function buildCredential(config) {
  if (config.FIREBASE_SERVICE_ACCOUNT_JSON) {
    return cert(JSON.parse(config.FIREBASE_SERVICE_ACCOUNT_JSON));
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
    return cert(JSON.parse(raw));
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

module.exports = { open };
