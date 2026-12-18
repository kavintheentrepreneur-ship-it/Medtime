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
  const [notifError, setNotifError] = useState<string | null>(null);
  const [cancellingTokenId, setCancellingTokenId] = useState<string | null>(null);
  const [confirmCancelTokenId, setConfirmCancelTokenId] = useState<string | null>(null);
  const [dismissedDelayIds, setDismissedDelayIds] = useState<Set<string>>(new Set());

  const modalRef = useRef<HTMLDivElement>(null);
  const keepButtonRef = useRef<HTMLButtonElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  // Focus trap and Escape listener for the Cancel Booking modal
  useEffect(() => {
    if (!confirmCancelTokenId) return;

    const timer = setTimeout(() => {
      keepButtonRef.current?.focus();
    }, 50);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setConfirmCancelTokenId(null);
      } else if (e.key === "Tab") {
        const focusable = [keepButtonRef.current, cancelButtonRef.current].filter(
          Boolean
        ) as HTMLElement[];
        if (focusable.length < 2) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [confirmCancelTokenId]);

  const handleExecuteCancel = async (tokenId: string) => {
    setCancellingTokenId(tokenId);
    setError(null);
    try {
      const res = await fetch("/api/tokens/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token_id: tokenId }),
      });

      const data = await res.json();
      if (!res.ok) {
        const errorMsg =
          data.message ||
          (data.error && !/^[A-Z0-9_]+$/.test(data.error) ? data.error : null) ||
          "Failed to cancel booking";
        throw new Error(errorMsg);
      }
      setTokens((prev) => prev.filter((t) => t.id !== tokenId));
      setConfirmCancelTokenId(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error cancelling token");
    } finally {
      setCancellingTokenId(null);
    }
  };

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
        const errData = await res.json().catch(() => null);
        const errorMsg =
          errData?.message ||
          (errData?.error && !/^[A-Z0-9_]+$/.test(errData.error) ? errData.error : null) ||
          "Failed to refresh active tokens";
        throw new Error(errorMsg);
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
    const interval = setInterval(() => {
      fetchActiveTokens();
    }, 15000);
    return () => clearInterval(interval);
  }, [fetchActiveTokens]);

  const handleEnableNotifications = async () => {
    setEnablingNotif(true);
    setNotifError(null);
    try {
      const res = await requestNotificationPermission();
      if (res.ok) {
        setIsNotifGranted(true);
      } else if (res.error) {
        setNotifError(res.error);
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
      <div className="space-y-8 animate-pulse" aria-hidden="true">
        <div
          className="overflow-hidden"
          style={{
            border: "var(--border)",
            borderRadius: "var(--radius)",
            backgroundColor: "var(--surface)",
          }}
        >
          {/* Hero Block Skeleton */}
          <div className="px-6 py-12 flex flex-col items-center justify-center space-y-3 bg-[var(--paper)]">
            <div
              className="h-4 w-44 bg-[rgba(18,22,29,0.08)]"
              style={{ borderRadius: "var(--radius)" }}
            />
            <div
              className="h-20 w-48 bg-[rgba(18,22,29,0.12)] my-2"
              style={{ borderRadius: "var(--radius)" }}
            />
            <div
              className="h-4 w-12 bg-[rgba(18,22,29,0.08)]"
              style={{ borderRadius: "var(--radius)" }}
            />
          </div>

          <div style={{ height: "1px", backgroundColor: "rgba(18,22,29,0.08)" }} />

          {/* Info Rows Skeleton */}
          <div className="p-6 space-y-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex justify-between items-center">
                <div
                  className="h-4 w-28 bg-[rgba(18,22,29,0.06)]"
                  style={{ borderRadius: "var(--radius)" }}
                />
                <div
                  className="h-4 w-16 bg-[rgba(18,22,29,0.08)]"
                  style={{ borderRadius: "var(--radius)" }}
                />
              </div>
            ))}
            <div className="pt-6">
              <div
                className="h-10 w-full bg-[rgba(18,22,29,0.06)]"
                style={{ borderRadius: "var(--radius)" }}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {canNotify && !isNotifGranted && (
        <div className="p-4" style={{ border: "var(--border)", borderRadius: "var(--radius)" }}>
          <div className="flex flex-col gap-3">
            <span className="text-[var(--ink)] text-sm">Enable alerts to know exactly when to leave.</span>
            <button
              type="button"
              onClick={handleEnableNotifications}
              disabled={enablingNotif}
              className="self-start px-4 py-2 bg-[var(--ink)] text-[var(--surface)] font-medium text-sm transition-opacity hover:opacity-80 disabled:opacity-50 cursor-pointer"
              style={{ borderRadius: "var(--radius)" }}
            >
              {enablingNotif ? "Enabling..." : "Enable notifications"}
            </button>
            {notifError && (
              <p className="text-xs text-[var(--muted)]">{notifError}</p>
            )}
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 text-[var(--urgent)] text-sm" style={{ border: "var(--border)", borderRadius: "var(--radius)" }}>
          {error}
        </div>
      )}

      {tokens.length === 0 ? (
        <div className="py-12 text-center space-y-4" style={{ border: "var(--border)", borderRadius: "var(--radius)" }}>
          <p className="text-[var(--ink)] font-medium">No active tokens today</p>
          <Link
            href="/clinics"
            className="inline-block px-5 py-2.5 bg-[var(--ink)] text-[var(--surface)] font-medium text-sm transition-opacity hover:opacity-80"
            style={{ borderRadius: "var(--radius)" }}
          >
            Book a token
          </Link>
        </div>
      ) : (
        <div className="space-y-8">
          {tokens.map((token) => {
            const leaveByTime = formatTime(token.leave_by_at);
            const predictedTime = formatTime(token.predicted_serve_at);
            const isLeaveNow = token.leave_now;
            const leaveByClock = leaveByTime
              ? leaveByTime.replace(/\s?(am|pm)$/i, "")
              : null;
            const leaveByMeridiem = leaveByTime
              ? /\bam\b/i.test(leaveByTime)
                ? "AM"
                : /\bpm\b/i.test(leaveByTime)
                ? "PM"
                : ""
              : "";
            const hasSessionOverflow =
              token.status === "waiting" &&
              (!token.leave_by_at || !token.predicted_serve_at);

            const isRecentDelay =
              Boolean(token.last_delay_message && token.last_delay_notified_at) &&
              (() => {
                const notifiedTime = new Date(token.last_delay_notified_at!).getTime();
                const diffMs = Date.now() - notifiedTime;
                return diffMs >= 0 && diffMs < 3600_000;
              })();
            const showDelayBanner = isRecentDelay && !dismissedDelayIds.has(token.id);

            return (
              <div
                key={token.id}
                className="overflow-hidden"
                style={{ border: "var(--border)", borderRadius: "var(--radius)", backgroundColor: "var(--surface)" }}
              >
                {/* Hero Block */}
                <div 
                  className="px-6 py-12 text-center transition-colors duration-300"
                  style={{ 
                    backgroundColor: isLeaveNow ? "var(--urgent)" : "var(--calm)",
                    color: "var(--surface)"
                  }}
                  aria-live="polite"
                  aria-atomic="true"
                >
                  <p className="mb-2 text-sm opacity-90 transition-opacity duration-300">
                    {isLeaveNow
                      ? "Leave now"
                      : hasSessionOverflow
                      ? `Session status for ${token.clinic_name}`
                      : `Leave for ${token.clinic_name} by`}
                  </p>
                  <div className="text-[80px] font-bold leading-none tracking-tight tabular-nums transition-opacity duration-300">
                    {leaveByClock ?? "--:--"}
                  </div>
                  {leaveByMeridiem && !isLeaveNow && (
                    <div className="text-xl mt-1 opacity-90">
                      {leaveByMeridiem}
                    </div>
                  )}
                  {hasSessionOverflow && (
                    <p className="text-xs mt-3 opacity-90">
                      Session ended or queue full — check with clinic
                    </p>
                  )}
                </div>

                {showDelayBanner && (
                  <div 
                    className="mx-6 mt-6 p-4 flex items-start justify-between gap-4 text-sm animate-in fade-in duration-200"
                    style={{
                      border: "var(--border)",
                      borderRadius: "var(--radius)",
                      backgroundColor: "var(--paper)",
                    }}
                  >
                    <div className="space-y-1">
                      <div className="font-bold text-[var(--ink)]">No rush</div>
                      <div className="text-[var(--muted)] leading-relaxed">
                        {token.last_delay_message}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDismissedDelayIds((prev) => new Set(prev).add(token.id))
                      }
                      className="text-[var(--muted)] hover:text-[var(--ink)] p-1 transition-colors cursor-pointer text-base leading-none shrink-0"
                      aria-label="Dismiss delay notification"
                    >
                      ✕
                    </button>
                  </div>
                )}

                <div style={{ height: "1px", backgroundColor: "rgba(18,22,29,0.08)", marginTop: showDelayBanner ? "1.5rem" : "0" }} />

                {/* Info Rows */}
                <div className="p-6 space-y-4 text-sm text-[var(--ink)]">
                  <div className="flex justify-between items-center">
                    <span className="text-[var(--muted)]">Status</span>
                    <span className="font-medium capitalize">{token.status}</span>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <span className="text-[var(--muted)]">Token number</span>
                    <span className="font-bold tabular-nums">#{token.token_no}</span>
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="text-[var(--muted)]">Now serving</span>
                    <span className="font-bold tabular-nums">
                      {token.current_token_no === 0 ? "—" : `#${token.current_token_no}`}
                    </span>
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="text-[var(--muted)]">Patients ahead</span>
                    <span className="font-medium tabular-nums">{token.patients_ahead}</span>
                  </div>

                  {predictedTime && (
                    <div className="flex justify-between items-center">
                      <span className="text-[var(--muted)]">Estimated consult</span>
                      <span className="font-medium tabular-nums">{predictedTime}</span>
                    </div>
                  )}

                  {token.doctor_not_arrived && (
                    <div className="flex justify-between items-center text-[var(--urgent)] font-medium">
                      <span>Doctor status</span>
                      <span>Not arrived</span>
                    </div>
                  )}

                  {token.status === "waiting" && (
                    <div className="pt-6">
                      <button
                        type="button"
                        onClick={() => setConfirmCancelTokenId(token.id)}
                        disabled={cancellingTokenId === token.id}
                        className="w-full py-3 min-h-[44px] font-medium text-sm transition-all hover:opacity-70 active:scale-[0.98] disabled:opacity-50 cursor-pointer flex items-center justify-center"
                        style={{ border: "1px solid var(--ink)", borderRadius: "var(--radius)", color: "var(--ink)", backgroundColor: "transparent" }}
                      >
                        Cancel booking
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          <div className="text-center">
            <Link
              href="/signup?edit=1"
              className="text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)] transition-colors"
            >
              Update travel mode or home location
            </Link>
          </div>
        </div>
      )}

      {/* Cancel Confirmation Modal */}
      {confirmCancelTokenId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[rgba(18,22,29,0.5)] animate-in fade-in duration-200"
          onClick={() => !cancellingTokenId && setConfirmCancelTokenId(null)}
        >
          <div
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-cancel-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-[var(--surface)] p-6 space-y-6 animate-in zoom-in-95 duration-150"
            style={{ border: "var(--border)", borderRadius: "var(--radius)" }}
          >
            <div className="space-y-2">
              <h2 id="confirm-cancel-title" className="text-lg font-bold text-[var(--ink)]">
                Cancel this booking?
              </h2>
              <p className="text-sm text-[var(--muted)] leading-relaxed">
                This will release your token and remove your spot from the queue.
              </p>
            </div>

            <div className="flex gap-3">
              <button
                ref={keepButtonRef}
                type="button"
                onClick={() => setConfirmCancelTokenId(null)}
                disabled={cancellingTokenId !== null}
                className="flex-1 py-3 px-4 bg-transparent text-[var(--ink)] font-medium text-sm transition-all hover:opacity-70 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]"
                style={{ border: "1px solid var(--ink)", borderRadius: "var(--radius)" }}
              >
                Keep booking
              </button>
              <button
                ref={cancelButtonRef}
                type="button"
                onClick={() => handleExecuteCancel(confirmCancelTokenId)}
                disabled={cancellingTokenId !== null}
                className="flex-1 py-3 px-4 bg-[var(--ink)] text-[var(--surface)] font-medium text-sm transition-all hover:opacity-85 active:scale-[0.98] disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]"
                style={{ borderRadius: "var(--radius)" }}
              >
                {cancellingTokenId ? "Cancelling..." : "Cancel booking"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
