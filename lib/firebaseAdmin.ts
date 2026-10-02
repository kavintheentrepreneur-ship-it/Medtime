// lib/firebaseAdmin.ts — Firebase Admin SDK singleton (Phase 4)
import "server-only";
import { initializeApp, getApps, cert, type App } from "firebase-admin/app";
import { getMessaging, type Messaging } from "firebase-admin/messaging";

let adminApp: App | undefined;

/**
 * Singleton initialization of Firebase Admin SDK using FIREBASE_SERVICE_ACCOUNT_JSON.
 * Supports both raw JSON string and base64-encoded JSON string.
 * Strictly never logs service account credentials or private keys.
 */
export function getFirebaseAdminApp(): App | null {
  if (adminApp) return adminApp;

  const existing = getApps();
  if (existing.length > 0) {
    adminApp = existing[0];
    return adminApp;
  }

  const rawOrBase64 = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (rawOrBase64 && rawOrBase64.trim() !== "") {
    try {
      let jsonString = rawOrBase64.trim();
      // If not starting with '{', decode as base64
      if (!jsonString.startsWith("{")) {
        jsonString = Buffer.from(jsonString, "base64").toString("utf8");
      }
      const serviceAccount = JSON.parse(jsonString) as Record<string, string>;
      adminApp = initializeApp({
        credential: cert(serviceAccount),
      });
      return adminApp;
    } catch {
      // In case of invalid JSON/base64, fallback to project ID
    }
  }

  const projectId =
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID;
  if (projectId) {
    try {
      adminApp = initializeApp({ projectId });
      return adminApp;
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Returns Firebase Admin Messaging instance, or null if initialization is unavailable.
 */
export function getAdminMessaging(): Messaging | null {
  const app = getFirebaseAdminApp();
  if (!app) return null;
  return getMessaging(app);
}
