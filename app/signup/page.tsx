"use client";

import { useState, useEffect, Suspense, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  onAuthStateChanged,
  type User,
} from "firebase/auth";
import { auth, googleProvider } from "@/lib/firebase/client";
import type { TransportMode } from "@/lib/types";

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [step, setStep] = useState<1 | 2>(1);
  const [checkingSession, setCheckingSession] = useState(true);
  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [transportMode, setTransportMode] = useState<TransportMode>("car");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [popupBlocked, setPopupBlocked] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  // Helper to establish server session once Firebase user is authenticated
  const processFirebaseUser = useCallback(
    async (user: User) => {
      setLoading(true);
      setError(null);
      setPopupBlocked(false);

      try {
        const idToken = await user.getIdToken();

        const res = await fetch("/api/auth/google-session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            idToken,
            uid: user.uid,
            email: user.email,
            name: user.displayName,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          const errorMsg =
            data.message ||
            (data.error && !/^[A-Z0-9_]+$/.test(data.error) ? data.error : null) ||
            "Failed to establish user session. Please try again.";
          throw new Error(errorMsg);
        }

        setUserName(data.customer.name);
        setUserEmail(data.customer.email || "");
        if (data.customer.transport_mode) {
          setTransportMode(data.customer.transport_mode);
        }

        if (data.customer.home_lat !== null && data.customer.home_lng !== null) {
          // User already completed setup — directly show homepage
          router.refresh();
          router.push("/");
        } else {
          // Advance to setup step
          setStep(2);
        }
      } catch (err: unknown) {
        console.error("[MedTime Sign-In Session Error]", err);
        const msg = err instanceof Error ? err.message : "Failed to establish user session";
        setError(msg);
      } finally {
        setLoading(false);
        setCheckingSession(false);
      }
    },
    [router]
  );

  useEffect(() => {
    let isMounted = true;

    // 1. Check existing server session
    fetch("/api/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!isMounted) return;

        if (data?.customer) {
          setUserName(data.customer.name);
          setUserEmail(data.customer.email || "");
          if (data.customer.transport_mode) {
            setTransportMode(data.customer.transport_mode);
          }

          if (data.customer.home_lat !== null && data.customer.home_lng !== null) {
            // Already signed up and configured -> go directly to homepage
            router.replace("/");
            return;
          } else {
            setStep(2);
            setCheckingSession(false);
            return;
          }
        }

        // 2. If no server session cookie, check if Firebase remembers client credentials
        const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
          if (!isMounted) return;
          if (firebaseUser) {
            await processFirebaseUser(firebaseUser);
          } else {
            setCheckingSession(false);
          }
        });

        return () => unsubscribe();
      })
      .catch(() => {
        if (isMounted) setCheckingSession(false);
      });

    // 3. Handle redirect sign-in result if returning from redirect flow
    getRedirectResult(auth)
      .then((result) => {
        if (result && result.user && isMounted) {
          processFirebaseUser(result.user);
        }
      })
      .catch((err: unknown) => {
        if (!isMounted) return;
        console.error("[MedTime Redirect Sign-In Error]", err);
        const msg = err instanceof Error ? err.message : "Redirect sign-in failed";
        setError(msg);
        setCheckingSession(false);
      });

    return () => {
      isMounted = false;
    };
  }, [router, searchParams, processFirebaseUser]);

  const handleGoogleSignIn = async () => {
    setError(null);
    setPopupBlocked(false);
    setLoading(true);

    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        await processFirebaseUser(result.user);
      }
    } catch (err: unknown) {
      console.error("[MedTime Google Sign-In Error]", err);
      const code = (err as { code?: string })?.code || "";
      const rawMsg = err instanceof Error ? err.message : "Failed to sign in";

      if (code === "auth/popup-closed-by-user" || rawMsg.includes("popup-closed-by-user") || rawMsg.includes("cancelled-popup-request")) {
        setError("Sign in cancelled");
      } else if (code === "auth/popup-blocked" || rawMsg.includes("popup-blocked")) {
        setPopupBlocked(true);
        setError("Sign-in popup was blocked by your browser. You can allow popups or use the direct redirect option below.");
      } else if (code === "auth/unauthorized-domain" || rawMsg.includes("unauthorized-domain")) {
        setError("Firebase error: domain is not authorized in Firebase Console.");
      } else if (code === "auth/network-request-failed") {
        setError("Network error. Please check your internet connection.");
      } else {
        setError(rawMsg);
      }
      setLoading(false);
    }
  };

  const handleGoogleRedirectSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err: unknown) {
      console.error("[MedTime Redirect Launch Error]", err);
      const msg = err instanceof Error ? err.message : "Failed to initiate redirect sign in";
      setError(msg);
      setLoading(false);
    }
  };

  const handleSavePreferencesAndLocation = () => {
    setLocationError(null);
    setLoading(true);

    if (!("geolocation" in navigator)) {
      setLocationError("Geolocation is not supported by your browser");
      setLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const lat = position.coords.latitude;
          const lng = position.coords.longitude;

          await fetch("/api/me", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ transport_mode: transportMode }),
          });

          const res = await fetch("/api/me/location", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ lat, lng }),
          });

          const data = await res.json();
          if (!res.ok) {
            const errorMsg =
              data.message ||
              (data.error && !/^[A-Z0-9_]+$/.test(data.error) ? data.error : null) ||
              "Failed to save location. Please try again.";
            throw new Error(errorMsg);
          }

          // Once signed up and saved, directly show homepage
          router.refresh();
          router.push("/");
        } catch (err: unknown) {
          setLocationError(err instanceof Error ? err.message : "Failed to save location");
          setLoading(false);
        }
      },
      (geoErr) => {
        setLoading(false);
        let msg = "Could not retrieve location";
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          msg = "Location access denied. Check your browser settings.";
        } else if (geoErr.code === geoErr.TIMEOUT) {
          msg = "Location request timed out";
        }
        setLocationError(msg);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  };

  if (checkingSession) {
    return (
      <div className="py-20 flex flex-col items-center justify-center space-y-4 animate-in fade-in duration-200">
        <div
          className="w-8 h-8 border-2 border-t-transparent rounded-full animate-spin"
          style={{ borderColor: "var(--ink)", borderTopColor: "transparent" }}
        />
        <p className="text-sm text-[var(--muted)]">Checking session...</p>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      <div className="flex items-center space-x-2 text-[var(--muted)] text-sm">
        <span className={step === 1 ? "font-bold text-[var(--ink)]" : ""}>1 Sign in</span>
        <span>—</span>
        <span className={step === 2 ? "font-bold text-[var(--ink)]" : ""}>2 Setup</span>
      </div>

      {step === 1 && (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold">Welcome to MedTime</h1>
            <p className="text-[var(--muted)] text-sm mt-1">
              Sign in to book and track your queue tokens
            </p>
          </div>

          {error && (
            <div
              className="p-4 bg-[var(--urgent)] text-[var(--surface)] text-sm space-y-2"
              style={{ borderRadius: "var(--radius)" }}
            >
              <p>{error}</p>
              {popupBlocked && (
                <button
                  type="button"
                  onClick={handleGoogleRedirectSignIn}
                  className="mt-2 px-3 py-1.5 bg-[var(--surface)] text-[var(--ink)] font-semibold text-xs rounded transition-opacity hover:opacity-80"
                >
                  Continue with Redirect instead
                </button>
              )}
            </div>
          )}

          <div className="space-y-4">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 py-4 bg-[var(--surface)] text-[var(--ink)] font-medium text-sm transition-opacity hover:opacity-70 disabled:opacity-50 cursor-pointer"
              style={{ border: "var(--border)", borderRadius: "var(--radius)" }}
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              {loading ? "Connecting..." : "Continue with Google"}
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-8">
          <div>
            <h1 className="text-2xl font-bold">
              {userName ? `Welcome, ${userName}` : "Complete setup"}
            </h1>
            <p className="text-sm text-[var(--muted)] mt-1">
              Choose your primary travel mode and allow location access to calculate leave-by times.
            </p>
          </div>

          <div className="space-y-3">
            <label className="block text-sm font-medium">Primary mode of travel</label>
            <div className="grid grid-cols-2 gap-3">
              {[
                { id: "car", label: "Car" },
                { id: "bike", label: "Two-wheeler" },
                { id: "public_transit", label: "Transit" },
                { id: "walk", label: "Walk" },
              ].map((m) => (
                <button
                  type="button"
                  key={m.id}
                  onClick={() => setTransportMode(m.id as TransportMode)}
                  className={`p-4 text-sm font-medium transition-colors cursor-pointer ${
                    transportMode === m.id
                      ? "bg-[var(--ink)] text-[var(--surface)]"
                      : "bg-[var(--surface)] text-[var(--ink)]"
                  }`}
                  style={{ border: transportMode === m.id ? "none" : "var(--border)", borderRadius: "var(--radius)" }}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <label className="block text-sm font-medium">Home location</label>
            <p className="text-sm text-[var(--muted)]">
              MedTime needs your location to notify you when to leave home for your appointment.
            </p>

            {locationError && (
              <div className="p-4 bg-[var(--urgent)] text-[var(--surface)] text-sm" style={{ borderRadius: "var(--radius)" }}>
                {locationError}
              </div>
            )}

            <button
              type="button"
              onClick={handleSavePreferencesAndLocation}
              disabled={loading}
              className="w-full py-4 bg-[var(--ink)] text-[var(--surface)] font-medium text-sm transition-opacity hover:opacity-80 disabled:opacity-50 cursor-pointer"
              style={{ borderRadius: "var(--radius)" }}
            >
              {loading ? "Saving location..." : "Save location"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-[var(--muted)]">
          Loading...
        </div>
      }
    >
      <SignupForm />
    </Suspense>
  );
}
