// Firebase Web SDK setup (Analytics + Firestore client) for the Bay & Bloor frontend.
// Values come from VITE_FIREBASE_* variables in .env (or Vercel Environment Variables).
import { initializeApp } from "firebase/app";
import { getAnalytics, isSupported } from "firebase/analytics";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

const configured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

export const app = configured ? initializeApp(firebaseConfig) : null;
export const firestore = app ? getFirestore(app) : null;
export const analytics = app && typeof window !== "undefined"
  ? isSupported().then((ok) => (ok ? getAnalytics(app) : null)).catch(() => null)
  : Promise.resolve(null);
