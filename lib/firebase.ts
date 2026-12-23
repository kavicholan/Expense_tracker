import { getApps, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';

export const usingEmulators = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true';
export const googleSignIn = process.env.NEXT_PUBLIC_GOOGLE_SIGN_IN === 'true';

// Next.js inlines these at build time, so each one has to be written out in full.
const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const isConfigured = usingEmulators || Object.values(config).every(Boolean);

let services: { auth: Auth; db: Firestore } | null = null;

export function firebase() {
  if (services) return services;
  const [existing] = getApps();
  const app = existing
    ?? initializeApp(usingEmulators ? { apiKey: 'local-emulator', projectId: 'demo-expense-tracker' } : config);
  services = { auth: getAuth(app), db: getFirestore(app) };
  if (!existing && usingEmulators) {
    connectAuthEmulator(services.auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(services.db, '127.0.0.1', 8080);
  }
  return services;
}
