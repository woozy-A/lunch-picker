import { initializeApp } from "firebase/app";
import {
  browserLocalPersistence, browserPopupRedirectResolver, connectAuthEmulator,
  GoogleAuthProvider, indexedDBLocalPersistence, initializeAuth,
  onAuthStateChanged, signInWithPopup, signOut,
} from "firebase/auth";

const config = {
  apiKey: "AIzaSyAwegJxZUp6bnCmowedt2WvS8Rudqv5IS4",
  authDomain: "babpick-549c6.firebaseapp.com",
  projectId: "babpick-549c6",
  storageBucket: "babpick-549c6.firebasestorage.app",
  messagingSenderId: "538395687142",
  appId: "1:538395687142:web:296294cce0d2c6b4c56327",
};

const emulate = import.meta.env.DEV && import.meta.env.VITE_USE_AUTH_EMULATOR === "true";
const app = initializeApp(emulate
  ? { apiKey: "demo-babpick", authDomain: "demo-babpick.firebaseapp.com", projectId: "demo-babpick" }
  : config, "babpick");
// Avoid opening the provider iframe for guests. Resolve the popup only on a click.
const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
if (emulate) connectAuthEmulator(auth, "http://127.0.0.1:9099");
auth.languageCode = "ko";

export function watchAccount(notify) {
  return onAuthStateChanged(auth, (user) => {
    notify(user ? { uid: user.uid, name: user.displayName, email: user.email } : null);
  });
}

export function login() {
  const google = new GoogleAuthProvider();
  google.setCustomParameters({ prompt: "select_account" });
  return signInWithPopup(auth, google, browserPopupRedirectResolver);
}

export function logout() {
  return signOut(auth);
}

let database;
export async function openLunchStore(uid) {
  const { createLunchStore, openDatabase } = await import("./firestore.mjs");
  database ??= openDatabase(app, emulate);
  return createLunchStore(database, uid);
}
