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
          router.replace("/signup");
          return;
        }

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
        if (res.status === 409 || data.error === "ALREADY_BOOKED") {
          setAlreadyBookedClinicId(clinicId);
          throw new Error(
            data.message || "You already have an active waiting token for this clinic today."
          );
        }
        if (res.status === 400 && data.error === "LOCATION_REQUIRED") {
          router.push("/signup");
          return;
        }
        if (data.error === "NO_SESSIONS_TODAY") {
          throw new Error(
            data.message || "No clinic sessions are scheduled for this clinic today."
          );
        }
        const errorMsg =
          data.message ||
          (data.error && !/^[A-Z0-9_]+$/.test(data.error) ? data.error : null) ||
          "Failed to book token. Please try again.";
        throw new Error(errorMsg);
      }

      router.push("/track");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to book token");
    } finally {
      setBookingClinicId(null);
    }
  };

  const formatTime = (timeStr: string) => {
    const parts = timeStr.split(":");
    if (parts.length < 2) return timeStr;
    const hour = parseInt(parts[0], 10);
    const minute = parts[1];
    const ampm = hour >= 12 ? "PM" : "AM";
    const formattedHour = hour % 12 === 0 ? 12 : hour % 12;
    return `${formattedHour}:${minute} ${ampm}`;
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse" aria-hidden="true">
        <div className="space-y-2">
          <div
            className="h-8 w-48 bg-[rgba(18,22,29,0.08)]"
            style={{ borderRadius: "var(--radius)" }}
          />
          <div
            className="h-4 w-64 bg-[rgba(18,22,29,0.05)]"
            style={{ borderRadius: "var(--radius)" }}
          />
        </div>

        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="bg-[var(--surface)] p-6 space-y-6"
              style={{ border: "var(--border)", borderRadius: "var(--radius)" }}
            >
              <div className="space-y-2">
                <div
                  className="h-5 w-48 bg-[rgba(18,22,29,0.08)]"
                  style={{ borderRadius: "var(--radius)" }}
                />
                <div
                  className="h-4 w-72 bg-[rgba(18,22,29,0.05)]"
                  style={{ borderRadius: "var(--radius)" }}
                />
              </div>
              <div className="space-y-2">
                <div
                  className="h-3 w-16 bg-[rgba(18,22,29,0.05)]"
                  style={{ borderRadius: "var(--radius)" }}
                />
                <div
                  className="h-6 w-40 bg-[rgba(18,22,29,0.06)]"
                  style={{ borderRadius: "var(--radius)" }}
                />
              </div>
              <div
                className="h-11 w-full bg-[rgba(18,22,29,0.08)]"
                style={{ borderRadius: "var(--radius)" }}
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div>
        <h1 className="text-2xl font-bold">Today&apos;s clinics</h1>
        <p className="text-[var(--muted)] text-sm mt-1">
          Select a clinic to reserve a token
        </p>
      </div>

      {error && (
        <div className="p-4 bg-[var(--urgent)] text-[var(--surface)] text-sm font-medium flex items-start justify-between" style={{ borderRadius: "var(--radius)" }}>
          <span>{error}</span>
          {alreadyBookedClinicId && (
            <Link
              href="/track"
              className="ml-4 font-bold underline hover:opacity-80 shrink-0"
            >
              View token
            </Link>
          )}
        </div>
      )}

      {clinics.length === 0 ? (
        <div className="py-12 text-center text-[var(--muted)] text-sm" style={{ border: "var(--border)", borderRadius: "var(--radius)" }}>
          No clinics available today
        </div>
      ) : (
        <div className="space-y-4">
          {clinics.map((clinic) => {
            const isBookingThis = bookingClinicId === clinic.id;

            return (
              <div
                key={clinic.id}
                className="bg-[var(--surface)] p-6 space-y-6 transition-colors"
                style={{ border: "var(--border)", borderRadius: "var(--radius)" }}
              >
                <div>
                  <h2 className="text-lg font-bold">{clinic.name}</h2>
                  {clinic.address && (
                    <p className="text-[var(--muted)] text-sm mt-1">
                      {clinic.address}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="text-[var(--muted)] text-sm">Timings</div>
                  {clinic.has_sessions_today ? (
                    <div className="flex flex-wrap gap-3">
                      {clinic.sessions.map((sess) => (
                        <span
                          key={sess.id}
                          className="text-[var(--ink)] text-sm font-medium tabular-nums"
                        >
                          {formatTime(sess.start_time)} – {formatTime(sess.end_time)}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[var(--muted)] text-sm">
                      No sessions today
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  disabled={!clinic.has_sessions_today || isBookingThis}
                  onClick={() => handleBookToken(clinic.id)}
                  className={`w-full py-3 px-4 font-medium text-sm transition-opacity cursor-pointer ${
                    clinic.has_sessions_today
                      ? "bg-[var(--ink)] text-[var(--surface)] hover:opacity-80 disabled:opacity-50"
                      : "bg-[var(--paper)] text-[var(--muted)] cursor-not-allowed"
                  }`}
                  style={{ borderRadius: "var(--radius)" }}
                >
                  {isBookingThis
                    ? "Booking token..."
                    : clinic.has_sessions_today
                    ? "Book token"
                    : "No sessions today"}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
