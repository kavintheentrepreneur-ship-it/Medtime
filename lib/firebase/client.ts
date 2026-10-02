import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// Initialize Firebase once on client
export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

/**
 * Requests Notification permission in the browser, obtains FCM registration token
 * using NEXT_PUBLIC_FIREBASE_VAPID_KEY, and posts it to /api/me/fcm-token.
 */
export async function requestNotificationPermission(): Promise<{
  ok: boolean;
  token?: string;
  error?: string;
}> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return { ok: false, error: "Notifications not supported in this environment" };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return { ok: false, error: "Notification permission denied" };
    }

    const { getMessaging, getToken } = await import("firebase/messaging");
    const messaging = getMessaging(app);

    const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;

    let serviceWorkerRegistration: ServiceWorkerRegistration | undefined;
    if ("serviceWorker" in navigator) {
      serviceWorkerRegistration = await navigator.serviceWorker.register(
        "/firebase-messaging-sw.js"
      );
    }

    const token = await getToken(messaging, {
      vapidKey: vapidKey || undefined,
      serviceWorkerRegistration,
    });

    if (!token) {
      return { ok: false, error: "Failed to obtain FCM registration token" };
    }

    const res = await fetch("/api/me/fcm-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });

    if (!res.ok) {
      return { ok: false, token, error: "Failed to persist token on server" };
    }

    return { ok: true, token };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Notification setup failed";
    return { ok: false, error: message };
  }
}
