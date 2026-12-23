import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';

export const FIREBASE_CONFIG = {
  apiKey: (process.env.EXPO_PUBLIC_FIREBASE_API_KEY || '').trim(),
  authDomain: (
    process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || 'super-rapido-auth.firebaseapp.com'
  ).trim(),
  projectId: (process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || 'super-rapido-auth').trim(),
  storageBucket: (
    process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ||
    'super-rapido-auth.firebasestorage.app'
  ).trim(),
  messagingSenderId: (
    process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '773263489880'
  ).trim(),
  appId: (
    process.env.EXPO_PUBLIC_FIREBASE_APP_ID || '1:773263489880:web:8f1576a6cea8ff8e4ec32d'
  ).trim(),
};

export function isFirebaseConfigured(): boolean {
  return Boolean(
    FIREBASE_CONFIG.apiKey &&
      FIREBASE_CONFIG.authDomain &&
      FIREBASE_CONFIG.projectId &&
      FIREBASE_CONFIG.appId
  );
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;

export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured()) {
    return null;
  }
  if (cachedApp) {
    return cachedApp;
  }
  cachedApp = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
  return cachedApp;
}

export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseApp();
  if (!app) {
    return null;
  }
  if (!cachedAuth) {
    cachedAuth = getAuth(app);
  }
  return cachedAuth;
}
