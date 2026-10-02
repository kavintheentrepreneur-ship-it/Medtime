"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { ActiveTokenInfo } from "@/lib/types";
import { requestNotificationPermission } from "@/lib/firebase/client";

export default function TrackPage() {
  const router = useRouter();
  const [tokens, setTokens] = useState<ActiveTokenInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date>(new Date());
  const [canNotify, setCanNotify] = useState<boolean>(false);
  const [isNotifGranted, setIsNotifGranted] = useState<boolean>(false);
  const [enablingNotif, setEnablingNotif] = useState<boolean>(false);

  // Check notification permission support on client
  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setCanNotify(true);
      setIsNotifGranted(Notification.permission === "granted");
    }
  }, []);

  const fetchActiveTokens = useCallback(async () => {
    try {
      const res = await fetch("/api/tokens/active");
      if (!res.ok) {
        if (res.status === 401) {
          router.replace("/signup");
          return;
        }
        throw new Error("Failed to refresh active tokens");
      }
      const data = await res.json();
      setTokens(data.tokens || []);
      setLastRefreshed(new Date());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error refreshing tokens");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchActiveTokens();

    // 15-second polling as specified
    const interval = setInterval(() => {
      fetchActiveTokens();
    }, 15000);

    return () => clearInterval(interval);
  }, [fetchActiveTokens]);

  const handleEnableNotifications = async () => {
    setEnablingNotif(true);
    try {
      const res = await requestNotificationPermission();
      if (res.ok) {
        setIsNotifGranted(true);
      }
    } finally {
      setEnablingNotif(false);
    }
  };

  const formatTime = (isoStr: string | null) => {
    if (!isoStr) return null;
    try {
      return new Date(isoStr).toLocaleTimeString("en-IN", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
        timeZone: "Asia/Kolkata",
      });
    } catch {
      return null;
    }
  };

  if (loading) {
    return (
      <div className="py-12 text-center space-y-3">
        <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs text-slate-500">Loading your tokens...</p>
      </div>
    );
  }

  return (
    <div className="py-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Your Active Tokens</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Auto-refreshing live queue status (every 15s)
          </p>
        </div>
        <button
          type="button"
          onClick={() => fetchActiveTokens()}
          className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition cursor-pointer"
        >
          🔄 Refresh
        </button>
      </div>

      {/* Enable Notifications Button (shown only if supported and not already granted) */}
      {canNotify && !isNotifGranted && (
        <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5 text-xs text-blue-900">
            <span className="text-lg">🔔</span>
            <span>Get alerted when it&apos;s time to leave home for your visit.</span>
          </div>
          <button
            type="button"
            onClick={handleEnableNotifications}
            disabled={enablingNotif}
            className="shrink-0 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-lg transition cursor-pointer shadow-xs disabled:opacity-50"
          >
            {enablingNotif ? "Enabling..." : "Enable notifications"}
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl">
          {error}
        </div>
      )}

      {tokens.length === 0 ? (
        <div className="py-12 text-center bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center text-2xl mx-auto">
            🎫
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-800">No active tokens today</h2>
            <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
              You haven&apos;t booked any clinic visits for today yet.
            </p>
          </div>
          <div>
            <Link
              href="/clinics"
              className="inline-flex items-center justify-center py-2.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition shadow-xs"
            >
              Book a token now
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {tokens.map((token) => {
            const leaveByTime = formatTime(token.leave_by_at);
            const predictedTime = formatTime(token.predicted_serve_at);

            return (
              <div
                key={token.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4"
              >
                {/* Card Header: Clinic Name & Status */}
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">{token.clinic_name}</h2>
                    <p className="text-xs text-slate-400 mt-0.5">Today&apos;s Token</p>
                  </div>
                  <span
                    className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                      token.status === "waiting"
                        ? "bg-amber-50 text-amber-700 border-amber-200"
                        : token.status === "finished"
                        ? "bg-slate-100 text-slate-600 border-slate-200"
                        : "bg-rose-50 text-rose-600 border-rose-200"
                    }`}
                  >
                    {token.status}
                  </span>
                </div>

                {/* Big Token Number Display */}
                <div className="flex items-center justify-between bg-slate-50 border border-slate-100 rounded-xl p-4">
                  <div>
                    <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                      Your Token Number
                    </div>
                    <div className="text-3xl font-extrabold text-emerald-600 tracking-tight">
                      #{token.token_no}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                      Now Serving
                    </div>
                    <div className="text-2xl font-bold text-slate-800">
                      {token.current_token_no === 0 ? "—" : `#${token.current_token_no}`}
                    </div>
                  </div>
                </div>

                {/* Queue Statistics */}
                <div className="grid grid-cols-2 gap-3 text-center text-xs">
                  <div className="bg-slate-50 border border-slate-100 rounded-lg p-2.5">
                    <div className="text-slate-400 font-medium">Patients ahead</div>
                    <div className="text-lg font-bold text-slate-800 mt-0.5">
                      {token.patients_ahead}
                    </div>
                  </div>

                  <div className="bg-slate-50 border border-slate-100 rounded-lg p-2.5">
                    <div className="text-slate-400 font-medium">Queue position</div>
                    <div className="text-lg font-bold text-slate-800 mt-0.5">
                      {token.status === "waiting"
                        ? token.patients_ahead === 0
                          ? "Next up"
                          : `${token.patients_ahead + 1}th in queue`
                        : "Finished"}
                    </div>
                  </div>
                </div>

                {/* Doctor Not Arrived Banner */}
                {token.doctor_not_arrived && (
                  <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-xl flex items-center gap-2">
                    <span className="text-base">⚠️</span>
                    <span className="font-semibold">Doctor has not arrived yet</span>
                  </div>
                )}

                {/* Leave-By Time & Predicted Serve Time */}
                {token.status === "waiting" && (
                  <div className="space-y-2">
                    {/* Leave Now Prominent Banner */}
                    {token.leave_now ? (
                      <div className="p-4 bg-rose-600 text-white rounded-xl flex items-center gap-3.5 shadow-md animate-pulse">
                        <span className="text-3xl">🏃💨</span>
                        <div>
                          <div className="font-extrabold text-base tracking-wide uppercase">
                            Leave now!
                          </div>
                          <div className="text-xs text-rose-100 mt-0.5">
                            Your appointment is approaching. Start your travel to the clinic now!
                          </div>
                        </div>
                      </div>
                    ) : (
                      /* Leave-By Time Display */
                      <div className="p-3.5 bg-blue-50 border border-blue-200 text-blue-900 rounded-xl flex items-center gap-3">
                        <span className="text-2xl">⏰</span>
                        <div>
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-600">
                            Leave by
                          </div>
                          <div className="text-lg font-extrabold text-blue-950">
                            {leaveByTime ? leaveByTime : "Calculating…"}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Estimated Serve Time */}
                    {predictedTime && (
                      <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl flex items-center gap-3">
                        <span className="text-xl">🩺</span>
                        <div>
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600">
                            Estimated Consultation Time
                          </div>
                          <div className="text-base font-bold text-emerald-950">
                            {predictedTime}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          <div className="pt-2 text-center">
            <Link
              href="/clinics"
              className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 transition"
            >
              + Book token for another clinic
            </Link>
          </div>
        </div>
      )}

      <div className="text-center text-[11px] text-slate-400 pt-2">
        Last updated: {lastRefreshed.toLocaleTimeString()}
      </div>
    </div>
  );
}
