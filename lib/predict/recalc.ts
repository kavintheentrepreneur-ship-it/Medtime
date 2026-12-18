// lib/predict/recalc.ts — Sequential clinic queue recalculation (Phase 4)
import "server-only";

import { createServerClient } from "@/lib/supabase/server";
import { getTodayDateString } from "@/lib/date";
import { config } from "@/lib/config";
import {
  predictForToken,
  computeFallback,
  getNowIsoInTimezone,
  DEFAULT_DOCTOR_DELAY_MINUTES,
  type PredictionSession,
} from "./predict";
import { sendLeaveByPush, sendDelayPush } from "@/lib/push";

/**
 * Checks whether a clinic can accept another token booking for the given date
 * based on today's sessions, day status, and current waiting queue length.
 */
export function evaluateBookingAvailability(params: {
  sessions: PredictionSession[];
  waitingCount: number;
  avgConsultMinutes: number;
  doctorArrived: boolean;
  nowIso?: string;
}): { acceptingBookings: boolean; reason: "NO_SESSIONS_TODAY" | "NO_SESSION_AVAILABLE" | null } {
  if (!params.sessions || params.sessions.length === 0) {
    return { acceptingBookings: false, reason: "NO_SESSIONS_TODAY" };
  }

  const nowIso = params.nowIso || getNowIsoInTimezone(config.app.timezone);
  const check = computeFallback({
    now_iso: nowIso,
    timezone: config.app.timezone,
    patient_token_no: params.waitingCount + 1,
    patients_ahead: params.waitingCount,
    avg_consult_minutes: params.avgConsultMinutes,
    buffer_minutes: params.avgConsultMinutes,
    travel_minutes: 0,
    doctor_arrived: params.doctorArrived,
    default_doctor_delay_minutes: DEFAULT_DOCTOR_DELAY_MINUTES,
    sessions_today: params.sessions,
    previous_token_prediction: null,
  });

  if (check.status !== "OK") {
    return { acceptingBookings: false, reason: "NO_SESSION_AVAILABLE" };
  }

  return { acceptingBookings: true, reason: null };
}

/**
 * Invalidates cached travel times for all waiting tokens belonging to a customer
 * today and triggers queue recalculation for each affected clinic.
 */
export async function recalcCustomerWaitingTokens(
  customerId: string,
  date?: string
): Promise<void> {
  const tokenDate = date || getTodayDateString();
  const supabase = createServerClient();

  const { data: tokens, error } = await supabase
    .from("tokens")
    .select("id, clinic_id")
    .eq("customer_id", customerId)
    .eq("token_date", tokenDate)
    .eq("status", "waiting");

  if (error || !tokens || tokens.length === 0) {
    return;
  }

  const tokenIds = tokens.map((t) => t.id);
  await supabase
    .from("tokens")
    .update({ travel_minutes_cached: null } as Record<string, unknown>)
    .in("id", tokenIds);

  const clinicIds = Array.from(new Set(tokens.map((t) => t.clinic_id)));
  for (const clinicId of clinicIds) {
    await recalcClinicDay(clinicId, tokenDate);
  }
}

/**
 * Recalculates predictions for all waiting tokens of a clinic for the given date.
 * Tokens are evaluated sequentially by token_no ascending so that each token's
 * prediction can correctly depend on the previous token's stored serve time.
 *
 * For every token:
 * - If isDelay is true: calls sendDelayPush(tokenId) and updates last_notified_predicted_serve_at.
 * - Else if changed is true: calls sendLeaveByPush(tokenId) and updates last_notified_predicted_serve_at.
 */
export async function recalcClinicDay(
  clinicId: string,
  date?: string
): Promise<void> {
  const tokenDate = date || getTodayDateString();
  const supabase = createServerClient();

  const { data: waitingTokens, error } = await supabase
    .from("tokens")
    .select("id")
    .eq("clinic_id", clinicId)
    .eq("token_date", tokenDate)
    .eq("status", "waiting")
    .order("token_no", { ascending: true });

  if (error || !waitingTokens || waitingTokens.length === 0) {
    return;
  }

  for (const tok of waitingTokens) {
    try {
      const { changed, isDelay } = await predictForToken(tok.id);

      if (isDelay) {
        await sendDelayPush(tok.id);
        const { data: freshTok } = await supabase
          .from("tokens")
          .select("predicted_serve_at")
          .eq("id", tok.id)
          .single();

        if (freshTok?.predicted_serve_at) {
          await supabase
            .from("tokens")
            .update({
              last_notified_predicted_serve_at: freshTok.predicted_serve_at,
            } as Record<string, unknown>)
            .eq("id", tok.id);
        }
      } else if (changed) {
        await sendLeaveByPush(tok.id);
        const { data: freshTok } = await supabase
          .from("tokens")
          .select("predicted_serve_at")
          .eq("id", tok.id)
          .single();

        if (freshTok?.predicted_serve_at) {
          await supabase
            .from("tokens")
            .update({
              last_notified_predicted_serve_at: freshTok.predicted_serve_at,
            } as Record<string, unknown>)
            .eq("id", tok.id);
        }
      }
    } catch {
      // Never let an individual token prediction failure break the queue
    }
  }
}
