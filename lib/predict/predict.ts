// lib/predict/predict.ts — Core prediction engine for Medtime (Phase 4)
import "server-only";

import { createServerClient } from "@/lib/supabase/server";
import { getTravelMinutes, getFallbackTravelMinutes } from "@/lib/travel";
import { promptTemplate } from "./promptTemplate";
import { config } from "@/lib/config";

/** Constant default doctor delay if not arrived */
export const DEFAULT_DOCTOR_DELAY_MINUTES = 20;

/** Gemini API call timeout (8 seconds) */
const GEMINI_TIMEOUT_MS = 8_000;

export interface PredictionSession {
  start_time: string; // "HH:MM" or "HH:MM:SS"
  end_time: string;   // "HH:MM" or "HH:MM:SS"
}

export interface PredictionInputs {
  now_iso: string;
  timezone: string;
  patient_token_no: number;
  patients_ahead: number;
  avg_consult_minutes: number;
  buffer_minutes: number;
  travel_minutes: number;
  doctor_arrived: boolean;
  default_doctor_delay_minutes: number;
  sessions_today: PredictionSession[];
  previous_token_prediction: {
    predicted_serve_iso: string | null;
  } | null;
}

export interface PredictionOutput {
  calc_trace: string[];
  status: "OK" | "INSUFFICIENT_DATA" | "NO_SESSION_AVAILABLE";
  predicted_serve_iso: string | null;
  leave_by_iso: string | null;
  leave_now: boolean;
  missing_fields: string[];
}

/**
 * Extracts the timezone offset string (+HH:MM or -HH:MM or Z) from an ISO string.
 * Defaults to "+05:30" (Asia/Kolkata) if none found.
 */
function extractOffset(isoString: string): string {
  const match = isoString.match(/([+-]\d{2}:\d{2}|Z)$/);
  if (match) return match[1];
  return "+05:30";
}

/**
 * Formats an epoch millisecond timestamp as an ISO 8601 string with the given offset string.
 */
function formatIsoWithOffset(epochMs: number, offsetStr: string): string {
  if (offsetStr === "Z") {
    return new Date(epochMs).toISOString();
  }

  const sign = offsetStr[0] === "-" ? -1 : 1;
  const parts = offsetStr.slice(1).split(":");
  const offsetMinutes = sign * (parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10));

  const localMs = epochMs + offsetMinutes * 60_000;
  const d = new Date(localMs);

  const pad = (n: number) => String(n).padStart(2, "0");
  const yyyy = d.getUTCFullYear();
  const MM = pad(d.getUTCMonth() + 1);
  const dd = pad(d.getUTCDate());
  const HH = pad(d.getUTCHours());
  const mm = pad(d.getUTCMinutes());
  const ss = pad(d.getUTCSeconds());

  return `${yyyy}-${MM}-${dd}T${HH}:${mm}:${ss}${offsetStr}`;
}

/**
 * Normalizes time t:
 * - If t is inside a session [start, end), return t.
 * - Else if a session starts after t, return that session's start.
 * - Else return null (NO_SESSION).
 */
function normalizeTime(
  t: number,
  sessionWindows: Array<{ start: number; end: number }>
): number | null {
  for (const s of sessionWindows) {
    if (t >= s.start && t < s.end) {
      return t;
    }
  }

  // Find earliest session starting after t
  let earliestAfter: number | null = null;
  for (const s of sessionWindows) {
    if (s.start >= t) {
      if (earliestAfter === null || s.start < earliestAfter) {
        earliestAfter = s.start;
      }
    }
  }

  return earliestAfter;
}

/**
 * Returns the current timestamp formatted as an ISO 8601 string with the UTC offset
 * for the given IANA timezone (e.g. "+05:30" for Asia/Kolkata).
 */
export function getNowIsoInTimezone(timezone: string = config.app.timezone): string {
  const now = new Date();
  const tzParts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    timeZoneName: "longOffset",
  }).formatToParts(now);
  const tzName = tzParts.find((p) => p.type === "timeZoneName")?.value;
  let offsetString = "+05:30";
  if (tzName && tzName.startsWith("GMT")) {
    const rawOffset = tzName.slice(3);
    offsetString = rawOffset === "" ? "Z" : rawOffset;
  }
  return formatIsoWithOffset(now.getTime(), offsetString);
}

/**
 * Pure TypeScript reimplementation of the exact prediction algorithm.
 * Strictly adheres to NORMALIZE, patients_ahead loop, doctor delay, sessions,
 * previous-prediction clamp, buffer+travel subtraction, and leave_now.
 */
export function computeFallback(inputs: PredictionInputs): PredictionOutput {
  const missing: string[] = [];

  if (!inputs.now_iso) missing.push("now");
  if (typeof inputs.patient_token_no !== "number") missing.push("patient_token_no");
  if (typeof inputs.patients_ahead !== "number") missing.push("patients_ahead");
  if (typeof inputs.avg_consult_minutes !== "number" || inputs.avg_consult_minutes <= 0) {
    missing.push("avg_consult_minutes");
  }
  if (typeof inputs.buffer_minutes !== "number") missing.push("buffer_minutes");
  if (typeof inputs.travel_minutes !== "number") missing.push("travel_minutes");
  if (typeof inputs.doctor_arrived !== "boolean") missing.push("doctor_arrived");
  if (!Array.isArray(inputs.sessions_today) || inputs.sessions_today.length === 0) {
    missing.push("sessions_today");
  }

  if (missing.length > 0) {
    return {
      calc_trace: ["Input validation failed"],
      status: "INSUFFICIENT_DATA",
      predicted_serve_iso: null,
      leave_by_iso: null,
      leave_now: false,
      missing_fields: missing,
    };
  }

  const offset = extractOffset(inputs.now_iso);
  const nowMs = new Date(inputs.now_iso).getTime();
  const datePrefix = inputs.now_iso.slice(0, 10);

  // Convert sessions to timestamp windows in ms
  const sessionWindows = inputs.sessions_today
    .map((s) => {
      const sStart = s.start_time.length === 5 ? `${s.start_time}:00` : s.start_time;
      const sEnd = s.end_time.length === 5 ? `${s.end_time}:00` : s.end_time;
      return {
        start: new Date(`${datePrefix}T${sStart}${offset}`).getTime(),
        end: new Date(`${datePrefix}T${sEnd}${offset}`).getTime(),
      };
    })
    .sort((a, b) => a.start - b.start);

  const calcTrace: string[] = [];

  // Step 1: t = now. If doctor_arrived is false, t = now + default_doctor_delay_minutes.
  let t = nowMs;
  if (!inputs.doctor_arrived) {
    t += inputs.default_doctor_delay_minutes * 60_000;
    calcTrace.push(`Doctor delayed: +${inputs.default_doctor_delay_minutes}m`);
  } else {
    calcTrace.push("Doctor present");
  }

  // Step 2: Repeat patients_ahead times: t = NORMALIZE(t); t = t + avg_consult_minutes.
  for (let i = 0; i < inputs.patients_ahead; i++) {
    const norm = normalizeTime(t, sessionWindows);
    if (norm === null) {
      return {
        calc_trace: [...calcTrace, `Queue advance halted at patient ${i + 1}: no session`],
        status: "NO_SESSION_AVAILABLE",
        predicted_serve_iso: null,
        leave_by_iso: null,
        leave_now: false,
        missing_fields: [],
      };
    }
    t = norm + inputs.avg_consult_minutes * 60_000;
  }
  calcTrace.push(`Queue advanced for ${inputs.patients_ahead} patients ahead`);

  // Step 3: t = NORMALIZE(t).
  // If previous_token_prediction is not null: t = NORMALIZE(max(t, previous predicted_serve_iso + avg_consult_minutes)).
  let norm = normalizeTime(t, sessionWindows);
  if (norm === null) {
    return {
      calc_trace: [...calcTrace, "No session available for current token serve time"],
      status: "NO_SESSION_AVAILABLE",
      predicted_serve_iso: null,
      leave_by_iso: null,
      leave_now: false,
      missing_fields: [],
    };
  }
  t = norm;

  if (inputs.previous_token_prediction?.predicted_serve_iso) {
    const prevServeMs = new Date(inputs.previous_token_prediction.predicted_serve_iso).getTime();
    const prevNextServe = prevServeMs + inputs.avg_consult_minutes * 60_000;
    if (prevNextServe > t) {
      t = prevNextServe;
      const prevNorm = normalizeTime(t, sessionWindows);
      if (prevNorm === null) {
        return {
          calc_trace: [...calcTrace, "No session after previous token clamp"],
          status: "NO_SESSION_AVAILABLE",
          predicted_serve_iso: null,
          leave_by_iso: null,
          leave_now: false,
          missing_fields: [],
        };
      }
      t = prevNorm;
      calcTrace.push("Clamped with previous token prediction");
    }
  }

  const predictedServeMs = t;
  const predictedServeIso = formatIsoWithOffset(predictedServeMs, offset);
  calcTrace.push(`Predicted serve: ${predictedServeIso}`);

  // Step 4: leave_by = predicted_serve - buffer_minutes - travel_minutes, rounded DOWN to whole minute.
  const totalDeductionMs = (inputs.buffer_minutes + inputs.travel_minutes) * 60_000;
  let leaveByMs = Math.floor((predictedServeMs - totalDeductionMs) / 60_000) * 60_000;

  // Step 5: If leave_by is earlier than now: leave_by = now and leave_now = true. Otherwise leave_now = false.
  let leaveNow = false;
  if (leaveByMs <= nowMs) {
    leaveByMs = nowMs;
    leaveNow = true;
    calcTrace.push("Leave now triggered (leave_by <= now)");
  } else {
    calcTrace.push("Leave by computed ahead of now");
  }

  const leaveByIso = formatIsoWithOffset(leaveByMs, offset);

  return {
    calc_trace: calcTrace.slice(0, 6),
    status: "OK",
    predicted_serve_iso: predictedServeIso,
    leave_by_iso: leaveByIso,
    leave_now: leaveNow,
    missing_fields: [],
  };
}

/**
 * Calls Gemini API with temperature 0 and strict JSON schema matching the OUTPUT shape.
 * Returns null on timeout (8s), invalid key, or invalid response shape.
 */
export async function callGemini(inputs: PredictionInputs): Promise<PredictionOutput | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }

  const filledPrompt = promptTemplate
    .replace("{{TIMEZONE}}", inputs.timezone)
    .replace("{{NOW_ISO}}", inputs.now_iso)
    .replace("{{PATIENT_TOKEN_NO}}", String(inputs.patient_token_no))
    .replace("{{PATIENTS_AHEAD}}", String(inputs.patients_ahead))
    .replace("{{AVG_CONSULT_MINUTES}}", String(inputs.avg_consult_minutes))
    .replace("{{BUFFER_MINUTES}}", String(inputs.buffer_minutes))
    .replace("{{TRAVEL_MINUTES}}", String(inputs.travel_minutes))
    .replace("{{DOCTOR_ARRIVED}}", String(inputs.doctor_arrived))
    .replace("{{DEFAULT_DOCTOR_DELAY_MINUTES}}", String(inputs.default_doctor_delay_minutes))
    .replace("{{SESSIONS_JSON}}", JSON.stringify(inputs.sessions_today))
    .replace(
      "{{PREVIOUS_PREDICTION_JSON}}",
      inputs.previous_token_prediction
        ? JSON.stringify(inputs.previous_token_prediction)
        : "null"
    );

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

    const modelName = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: filledPrompt }] }],
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              calc_trace: {
                type: "ARRAY",
                items: { type: "STRING" },
              },
              status: {
                type: "STRING",
                enum: ["OK", "INSUFFICIENT_DATA", "NO_SESSION_AVAILABLE"],
              },
              predicted_serve_iso: { type: "STRING", nullable: true },
              leave_by_iso: { type: "STRING", nullable: true },
              leave_now: { type: "BOOLEAN" },
              missing_fields: {
                type: "ARRAY",
                items: { type: "STRING" },
              },
            },
            required: [
              "calc_trace",
              "status",
              "predicted_serve_iso",
              "leave_by_iso",
              "leave_now",
              "missing_fields",
            ],
          },
        },
      }),
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      return null;
    }

    interface GeminiResponse {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
    }

    const json = (await response.json()) as GeminiResponse;
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;

    const parsed = JSON.parse(rawText) as PredictionOutput;

    // Strict validation
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !Array.isArray(parsed.calc_trace) ||
      !["OK", "INSUFFICIENT_DATA", "NO_SESSION_AVAILABLE"].includes(parsed.status) ||
      typeof parsed.leave_now !== "boolean" ||
      !Array.isArray(parsed.missing_fields)
    ) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

/**
 * Predicts serve time and leave-by time for a single token.
 * Stores result in Supabase and returns whether the prediction changed significantly.
 */
export async function predictForToken(
  tokenId: string
): Promise<{ changed: boolean; isDelay: boolean }> {
  const supabase = createServerClient();

  // a. Load the token
  let { data: token, error: tokErr } = await supabase
    .from("tokens")
    .select(
      "id, clinic_id, customer_id, token_no, token_date, status, predicted_serve_at, leave_by_at, leave_now, travel_minutes_cached, prediction_source, last_notified_leave_now, last_notified_predicted_serve_at"
    )
    .eq("id", tokenId)
    .single();

  if (tokErr) {
    const fallback = await supabase
      .from("tokens")
      .select(
        "id, clinic_id, customer_id, token_no, token_date, status, predicted_serve_at, leave_by_at, leave_now, travel_minutes_cached, prediction_source, last_notified_leave_now"
      )
      .eq("id", tokenId)
      .single();
    if (fallback.data) {
      token = {
        ...fallback.data,
        last_notified_predicted_serve_at: null,
      } as typeof token;
      tokErr = null;
    }
  }

  if (tokErr || !token) {
    return { changed: false, isDelay: false };
  }

  // Load clinic day status
  const { data: dayStatus } = await supabase
    .from("clinic_day_status")
    .select("avg_consult_minutes, doctor_not_arrived")
    .eq("clinic_id", token.clinic_id)
    .eq("status_date", token.token_date)
    .maybeSingle();

  const avgConsultMinutes = dayStatus?.avg_consult_minutes ?? 10;
  const doctorArrived = dayStatus ? !dayStatus.doctor_not_arrived : true;

  // Load today's clinic sessions
  const { data: sessions } = await supabase
    .from("clinic_sessions")
    .select("start_time, end_time")
    .eq("clinic_id", token.clinic_id)
    .eq("session_date", token.token_date)
    .order("start_time", { ascending: true });

  const sessionsToday: PredictionSession[] = (sessions || []).map((s) => ({
    start_time: s.start_time,
    end_time: s.end_time,
  }));

  // Load customer
  const { data: customer } = await supabase
    .from("customers")
    .select("home_lat, home_lng, transport_mode")
    .eq("id", token.customer_id)
    .single();

  // Load clinic coordinates for travel calculation
  const { data: clinic } = await supabase
    .from("clinics")
    .select("lat, lng")
    .eq("id", token.clinic_id)
    .single();

  // Load nearest earlier unfinished token prediction for the same clinic and date
  const { data: earlierToken } = await supabase
    .from("tokens")
    .select("predicted_serve_at")
    .eq("clinic_id", token.clinic_id)
    .eq("token_date", token.token_date)
    .eq("status", "waiting")
    .lt("token_no", token.token_no)
    .not("predicted_serve_at", "is", null)
    .order("token_no", { ascending: false })
    .limit(1)
    .maybeSingle();

  const previousTokenPrediction = earlierToken?.predicted_serve_at
    ? { predicted_serve_iso: earlierToken.predicted_serve_at }
    : null;

  // b. patients_ahead: count of tokens for same clinic_id and token_date with status 'waiting' and token_no < this token's
  const { count: waitingCount } = await supabase
    .from("tokens")
    .select("*", { count: "exact", head: true })
    .eq("clinic_id", token.clinic_id)
    .eq("token_date", token.token_date)
    .eq("status", "waiting")
    .lt("token_no", token.token_no);

  const patientsAhead = waitingCount ?? 0;

  // c. travel_minutes: reuse travel_minutes_cached if already set, else call getTravelMinutes and cache
  let travelMinutes: number;
  if (token.travel_minutes_cached !== null && token.travel_minutes_cached !== undefined) {
    travelMinutes = token.travel_minutes_cached;
  } else if (
    customer?.home_lat !== null &&
    customer?.home_lat !== undefined &&
    customer?.home_lng !== null &&
    customer?.home_lng !== undefined &&
    clinic?.lat !== null &&
    clinic?.lat !== undefined &&
    clinic?.lng !== null &&
    clinic?.lng !== undefined
  ) {
    const orsResult = await getTravelMinutes(
      customer.home_lat,
      customer.home_lng,
      clinic.lat,
      clinic.lng,
      customer.transport_mode || "car"
    );

    travelMinutes =
      orsResult ??
      getFallbackTravelMinutes(
        customer.home_lat,
        customer.home_lng,
        clinic.lat,
        clinic.lng,
        customer.transport_mode || "car"
      );
  } else {
    travelMinutes = 15; // default fallback if no location
  }

  // d. default_doctor_delay_minutes = 20
  const defaultDoctorDelayMinutes = DEFAULT_DOCTOR_DELAY_MINUTES;

  // e. buffer_minutes = avg_consult_minutes
  const bufferMinutes = avgConsultMinutes;

  const timezone = config.app.timezone;
  const now = new Date();
  const nowIso = getNowIsoInTimezone(timezone);

  const inputs: PredictionInputs = {
    now_iso: nowIso,
    timezone,
    patient_token_no: token.token_no,
    patients_ahead: patientsAhead,
    avg_consult_minutes: avgConsultMinutes,
    buffer_minutes: bufferMinutes,
    travel_minutes: travelMinutes,
    doctor_arrived: doctorArrived,
    default_doctor_delay_minutes: defaultDoctorDelayMinutes,
    sessions_today: sessionsToday,
    previous_token_prediction: previousTokenPrediction,
  };

  // f. computeFallback
  const fallback = computeFallback(inputs);

  let finalOutput: PredictionOutput = fallback;
  let predictionSource: "gemini" | "fallback" = "fallback";

  // Pre-check the ~3-hour Gemini window
  const threeHoursFromNowMs = now.getTime() + 3 * 60 * 60_000;
  const fallbackServeMs = fallback.predicted_serve_iso
    ? new Date(fallback.predicted_serve_iso).getTime()
    : null;

  if (fallbackServeMs && fallbackServeMs <= threeHoursFromNowMs) {
    const gemini = await callGemini(inputs);
    if (gemini && gemini.status === "OK" && gemini.leave_by_iso && fallback.leave_by_iso) {
      const geminiLeaveByMs = new Date(gemini.leave_by_iso).getTime();
      const fallbackLeaveByMs = new Date(fallback.leave_by_iso).getTime();
      const diffMinutes = Math.abs(geminiLeaveByMs - fallbackLeaveByMs) / 60_000;

      // If its leave_by differs from fallback by at most 1 minute, store Gemini's result
      if (diffMinutes <= 1.0) {
        finalOutput = gemini;
        predictionSource = "gemini";
      }
    }
  }

  // g. Update tokens in Supabase
  const tokenUpdate: Record<string, unknown> = {
    predicted_serve_at: finalOutput.predicted_serve_iso,
    leave_by_at: finalOutput.leave_by_iso,
    leave_now: finalOutput.leave_now,
    prediction_updated_at: new Date().toISOString(),
    travel_minutes_cached: travelMinutes,
    prediction_source: predictionSource,
  };
  if (!finalOutput.leave_now) {
    tokenUpdate.last_notified_leave_now = false;
  }

  await supabase
    .from("tokens")
    .update(tokenUpdate)
    .eq("id", token.id);

  // h. Return { changed: boolean }
  // true if:
  // 1. this is the first computation (predicted_serve_at was null)
  // 2. leave_now flipped from false to true
  // 3. leave_by_at moved by more than 15 minutes
  const isFirstComputation = token.predicted_serve_at === null || token.leave_by_at === null;
  const leaveNowFlipped = !token.leave_now && finalOutput.leave_now;

  let leaveByMoved15Min = false;
  if (token.leave_by_at && finalOutput.leave_by_iso) {
    const oldMs = new Date(token.leave_by_at).getTime();
    const newMs = new Date(finalOutput.leave_by_iso).getTime();
    if (Math.abs(newMs - oldMs) > 15 * 60_000) {
      leaveByMoved15Min = true;
    }
  }

  const changed = isFirstComputation || leaveNowFlipped || leaveByMoved15Min;

  // Phase 5: Delay calculation
  // DELAY_THRESHOLD_MINUTES = 10 (constant in code, not nurse-configurable)
  const DELAY_THRESHOLD_MINUTES = 10;
  const prevLastNotifiedLeaveNow = token.last_notified_leave_now === true;
  const prevNotifiedServeMs = token.last_notified_predicted_serve_at
    ? new Date(token.last_notified_predicted_serve_at).getTime()
    : null;
  const newServeMs = finalOutput.predicted_serve_iso
    ? new Date(finalOutput.predicted_serve_iso).getTime()
    : null;

  const isDelay =
    prevLastNotifiedLeaveNow &&
    prevNotifiedServeMs !== null &&
    newServeMs !== null &&
    newServeMs - prevNotifiedServeMs > DELAY_THRESHOLD_MINUTES * 60_000;

  return { changed, isDelay };
}
