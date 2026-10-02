"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { ClinicWithSessions } from "@/lib/types";

export default function ClinicsPage() {
  const router = useRouter();
  const [clinics, setClinics] = useState<ClinicWithSessions[]>([]);
  const [loading, setLoading] = useState(true);
  const [bookingClinicId, setBookingClinicId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [alreadyBookedClinicId, setAlreadyBookedClinicId] = useState<string | null>(null);

  useEffect(() => {
    // 1. Verify user session and home location
    fetch("/api/me")
      .then((res) => {
        if (!res.ok) {
          router.replace("/signup");
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (!data?.customer) return;

        if (data.customer.home_lat === null || data.customer.home_lng === null) {
          router.replace("/signup?step=3");
          return;
        }

        // 2. Fetch clinics with today's sessions
        return fetch("/api/clinics")
          .then((res) => {
            if (!res.ok) throw new Error("Failed to load clinics");
            return res.json();
          })
          .then((clinicData) => {
            setClinics(clinicData.clinics || []);
          });
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Error loading data");
      })
      .finally(() => {
        setLoading(false);
      });
  }, [router]);

  const handleBookToken = async (clinicId: string) => {
    setError(null);
    setAlreadyBookedClinicId(null);
    setBookingClinicId(clinicId);

    try {
      const res = await fetch("/api/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clinic_id: clinicId }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (res.status === 409) {
          setAlreadyBookedClinicId(clinicId);
          throw new Error("You already have an active token for this clinic today.");
        }
        if (res.status === 400 && data.error === "LOCATION_REQUIRED") {
          router.push("/signup?step=3");
          return;
        }
        throw new Error(data.message || data.error || "Failed to book token");
      }

      // Successful booking -> navigate to tracking
      router.push("/track");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to book token");
    } finally {
      setBookingClinicId(null);
    }
  };

  const formatTime = (timeStr: string) => {
    // Expected format "HH:MM:SS" or "HH:MM"
    const parts = timeStr.split(":");
    if (parts.length < 2) return timeStr;
    const hour = parseInt(parts[0], 10);
    const minute = parts[1];
    const ampm = hour >= 12 ? "PM" : "AM";
    const formattedHour = hour % 12 === 0 ? 12 : hour % 12;
    return `${formattedHour}:${minute} ${ampm}`;
  };

  if (loading) {
    return (\n      <div className=\"py-12 text-center space-y-3\">\n        <div className=\"w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto\" />\n        <p className=\"text-xs text-slate-500\">Loading clinics...</p>\n      </div>\n    );\n  }\n\n  return (\n    <div className=\"py-6 space-y-5\">\n      <div>\n        <h1 className=\"text-xl font-bold text-slate-900\">Today&apos;s Clinics</h1>\n        <p className=\"text-xs text-slate-500 mt-1\">\n          Select a clinic to reserve an online queue token for today\n        </p>\n      </div>\n\n      {error && (\n        <div className=\"p-3.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-start justify-between\">\n          <span>{error}</span>\n          {alreadyBookedClinicId && (\n            <Link\n              href=\"/track\"\n              className=\"ml-2 font-bold underline hover:text-rose-900 shrink-0\"\n            >\n              View Token →\n            </Link>\n          )}\n        </div>\n      )}\n\n      {clinics.length === 0 ? (\n        <div className=\"py-12 text-center bg-white border border-slate-200 rounded-2xl p-6\">\n          <p className=\"text-sm font-medium text-slate-700\">No clinics registered yet</p>\n          <p className=\"text-xs text-slate-400 mt-1\">Please check back later.</p>\n        </div>\n      ) : (\n        <div className=\"space-y-4\">\n          {clinics.map((clinic) => {\n            const isBookingThis = bookingClinicId === clinic.id;\n\n            return (\n              <div\n                key={clinic.id}\n                className=\"bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 transition hover:border-slate-300\"\n              >\n                <div>\n                  <h2 className=\"text-base font-bold text-slate-900\">{clinic.name}</h2>\n                  {clinic.address && (\n                    <p className=\"text-xs text-slate-500 mt-1 leading-relaxed\">\n                      📍 {clinic.address}\n                    </p>\n                  )}\n                </div>\n\n                <div className=\"bg-slate-50 border border-slate-100 rounded-xl p-3\">\n                  <div className=\"text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5\">\n                    Today&apos;s Timings\n                  </div>\n                  {clinic.has_sessions_today ? (\n                    <div className=\"flex flex-wrap gap-2\">\n                      {clinic.sessions.map((sess) => (\n                        <span\n                          key={sess.id}\n                          className=\"inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60\"\n                        >\n                          🕒 {formatTime(sess.start_time)} &ndash; {formatTime(sess.end_time)}\n                        </span>\n                      ))}\n                    </div>\n                  ) : (\n                    <p className=\"text-xs text-amber-600 font-medium\">\n                      No sessions scheduled for today\n                    </p>\n                  )}\n                </div>\n\n                <button\n                  type=\"button\"\n                  disabled={!clinic.has_sessions_today || isBookingThis}\n                  onClick={() => handleBookToken(clinic.id)}\n                  className={`w-full py-3 px-4 rounded-xl font-semibold text-sm transition shadow-xs cursor-pointer ${\n                    clinic.has_sessions_today\n                      ? \"bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white disabled:opacity-50\"\n                      : \"bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200\"\n                  }`}\n                >\n                  {isBookingThis\n                    ? \"Booking Token...\"\n                    : clinic.has_sessions_today\n                    ? \"Book Token\"\n                    : \"No Sessions Today\"}\n                </button>\n              </div>\n            );\n          })}\n        </div>\n      )}\n    </div>\n  );\n}\n