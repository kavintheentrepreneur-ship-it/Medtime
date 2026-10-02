"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signInWithPopup } from "firebase/auth";
import { auth, googleProvider } from "@/lib/firebase/client";
import type { TransportMode } from "@/lib/types";

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [step, setStep] = useState<1 | 2>(1);
  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [transportMode, setTransportMode] = useState<TransportMode>("car");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);

  // Check existing session on load
  useEffect(() => {
    fetch("/api/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.customer) {
          setUserName(data.customer.name);
          setUserEmail(data.customer.email || "");
          if (data.customer.transport_mode) {
            setTransportMode(data.customer.transport_mode);
          }

          if (data.customer.home_lat !== null && data.customer.home_lng !== null) {
            router.push("/clinics");
          } else {
            setStep(2);
          }
        }
      })
      .catch(() => {});
  }, [router, searchParams]);

  // Google Sign In with Firebase Popup
  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);

    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;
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
        throw new Error(data.error || "Failed to establish user session");
      }

      setUserName(data.customer.name);
      setUserEmail(data.customer.email || "");
      if (data.customer.transport_mode) {
        setTransportMode(data.customer.transport_mode);
      }

      if (data.customer.home_lat !== null && data.customer.home_lng !== null) {
        router.push("/clinics");
      } else {
        setStep(2);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to sign in with Google";
      if (msg.includes("popup-closed-by-user") || msg.includes("cancelled-popup-request")) {
        setError("Sign-in cancelled. Please click the button to try again.");
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Save Transport Mode & Geolocation (NO Phone Number required)
  const handleSavePreferencesAndLocation = () => {
    setLocationError(null);
    setLoading(true);

    if (!("geolocation" in navigator)) {
      setLocationError("Geolocation is not supported by your browser. Please use a modern browser.");
      setLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const lat = position.coords.latitude;
          const lng = position.coords.longitude;

          // 1. Update transport mode
          await fetch("/api/me", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ transport_mode: transportMode }),
          });

          // 2. Save location
          const res = await fetch("/api/me/location", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ lat, lng }),
          });

          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || "Failed to save location coordinates.");
          }

          router.push("/clinics");
        } catch (err: unknown) {
          setLocationError(err instanceof Error ? err.message : "Failed to save preferences.");
          setLoading(false);
        }
      },
      (geoErr) => {
        setLoading(false);
        let msg = "Could not retrieve your location.";
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          msg =
            "Location access was denied. To enable it, click the site settings / lock icon in your browser address bar, turn on Location permission for this site, and click 'Try again'.";
        } else if (geoErr.code === geoErr.TIMEOUT) {
          msg = "Location request timed out. Please check your GPS/network signal and tap 'Try again'.";
        } else {
          msg = "Location unavailable. Please make sure location services are enabled on your device.";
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

  return (
    <div className="py-6">
      {/* Step Indicators */}
      <div className="flex items-center justify-center space-x-6 mb-8 max-w-xs mx-auto">
        <div className="flex flex-col items-center">
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
              step >= 1 ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-500"
            }`}
          >
            1
          </div>
          <span className="text-[11px] text-slate-500 mt-1">Sign In</span>
        </div>
        <div className={`h-0.5 w-12 ${step === 2 ? "bg-emerald-500" : "bg-slate-200"}`} />
        <div className="flex flex-col items-center">
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
              step === 2 ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-500"
            }`}
          >
            2
          </div>
          <span className="text-[11px] text-slate-500 mt-1">Location & Mode</span>
        </div>
      </div>

      {/* STEP 1: GOOGLE AUTH */}
      {step === 1 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
          <div className="text-center mb-6">
            <h1 className="text-xl font-bold text-slate-900">Welcome to ClinicQ</h1>
            <p className="text-sm text-slate-500 mt-1">
              Sign in with your Google account to book and track clinic queue tokens.
            </p>
          </div>

          {error && (
            <div className="mb-5 p-3.5 bg-red-50 text-red-700 text-xs rounded-lg border border-red-200">
              <p className="font-semibold mb-1">Sign-in Notice</p>
              <p>{error}</p>
            </div>
          )}

          <div className="space-y-4">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 py-3 px-4 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm rounded-lg border border-slate-300 shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-1 disabled:opacity-50 cursor-pointer"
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
              {loading ? "Connecting to Google..." : "Continue with Google"}
            </button>

            <div className="pt-2 text-center text-xs text-slate-400">
              Instant access • No password or phone OTP required
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: TRANSPORT MODE & LOCATION */}
      {step === 2 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
          <div className="text-center mb-6">
            <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-3">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
                />
              </svg>
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              {userName ? `Welcome, ${userName}!` : "Complete Your Profile"}
            </h2>
            {userEmail && <p className="text-xs text-slate-500 mt-0.5">{userEmail}</p>}
            <p className="text-sm text-slate-600 mt-2">
              Choose your travel mode and save your home location to calculate your leave-by times.
            </p>
          </div>

          {/* Transport Mode Selection */}
          <div className="mb-6">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
              Primary Mode of Travel
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: "car", label: "Car / Cab", icon: "🚗" },
                { id: "bike", label: "Two-Wheeler", icon: "🛵" },
                { id: "public_transit", label: "Bus / Metro", icon: "🚌" },
                { id: "walk", label: "Walking", icon: "🚶" },
              ].map((m) => (\n                <button\n                  type=\"button\"\n                  key={m.id}\n                  onClick={() => setTransportMode(m.id as TransportMode)}\n                  className={`p-3 border rounded-lg flex items-center gap-2.5 text-sm font-medium transition-all cursor-pointer ${\n                    transportMode === m.id\n                      ? \"border-emerald-600 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-600\"\n                      : \"border-slate-200 hover:border-slate-300 text-slate-700 bg-white\"\n                  }`}\n                >\n                  <span className=\"text-lg\">{m.icon}</span>\n                  <span>{m.label}</span>\n                </button>\n              ))}\n            </div>\n          </div>\n\n          {/* Geolocation Section */}\n          <div className=\"mb-6\">\n            <label className=\"block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2\">\n              Home Location Permission\n            </label>\n            <div className=\"bg-slate-50 rounded-lg p-3 text-xs text-slate-600 mb-3 border border-slate-200\">\n              ClinicQ uses your location exclusively to notify you when to leave home for your appointment.\n            </div>\n\n            {locationError && (\n              <div className=\"mb-4 p-3 bg-red-50 text-red-700 text-xs rounded-lg border border-red-200\">\n                <p className=\"font-semibold mb-1\">Location Notice</p>\n                <p>{locationError}</p>\n              </div>\n            )}\n\n            <button\n              type=\"button\"\n              onClick={handleSavePreferencesAndLocation}\n              disabled={loading}\n              className=\"w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm rounded-lg shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-1 disabled:opacity-50 cursor-pointer\"\n            >\n              {loading ? \"Detecting & Saving Location...\" : \"Allow Location Access & Continue\"}\n            </button>\n          </div>\n        </div>\n      )}\n    </div>\n  );\n}\n\nexport default function SignupPage() {\n  return (\n    <Suspense\n      fallback={\n        <div className=\"flex justify-center items-center py-12\">\n          <div className=\"w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin\"></div>\n        </div>\n      }\n    >\n      <SignupForm />\n    </Suspense>\n  );\n}\n