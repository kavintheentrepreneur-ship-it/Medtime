// lib/push.ts — Push notification delivery via Firebase Admin (Phase 4)
import "server-only";

import { getAdminMessaging } from "@/lib/firebaseAdmin";
import { createServerClient } from "@/lib/supabase/server";

export interface PushResult {
  ok: boolean;
  unregistered?: boolean;
}

/**
 * Sends a push notification via Firebase Admin Cloud Messaging.
 * On a "registration-token-not-registered" error, clears the customer's fcm_token in Supabase.
 * Strictly never logs FCM tokens or secrets.
 */
export async function sendPush(
  fcmToken: string,
  title: string,
  body: string,
  data?: Record<string, string>,
  customerId?: string
): Promise<PushResult> {
  const messaging = getAdminMessaging();
  if (!messaging) {
    return { ok: false };
  }

  try {
    await messaging.send({
      token: fcmToken,
      notification: { title, body },
      data: data || {},
      webpush: {
        headers: { Urgency: "high" },
        notification: {
          icon: "/icon-192.png",
          badge: "/icon-192.png",
          requireInteraction: true,
        },
      },
    });

    return { ok: true };
  } catch (err: unknown) {
    const errorCode =
      err && typeof err === "object" && "code" in err
        ? String((err as { code: unknown }).code)
        : "";
    const errorMessage = err instanceof Error ? err.message : "";

    const isUnregistered =
      errorCode.includes("registration-token-not-registered") ||
      errorMessage.includes("registration-token-not-registered") ||
      errorMessage.includes("UNREGISTERED");

    if (isUnregistered && customerId) {
      try {
        const supabase = createServerClient();
        await supabase
          .from("customers")
          .update({ fcm_token: null } as Record<string, unknown>)
          .eq("id", customerId);
      } catch {
        // Silently ignore DB errors during cleanup
      }
      return { ok: false, unregistered: true };
    }

    return { ok: false };
  }
}

/**
 * Formats a Date/ISO string to local time string (e.g., "10:30 AM")
 */
function formatLocalTime(isoString: string): string {
  try {
    const d = new Date(isoString);
    const timezone = process.env.APP_TIMEZONE || "Asia/Kolkata";
    return d.toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: timezone,
    });
  } catch {
    return isoString;
  }
}

/**
 * Sends the leave-by or leave-now push notification for a specific token.
 * Loads the token, customer fcm_token, clinic name.
 * Skips silently if no fcm_token.
 * Updates last_notified_leave_by_at and last_notified_leave_now upon delivery.
 */
export async function sendLeaveByPush(tokenId: string): Promise<boolean> {
  const supabase = createServerClient();

  // Load token details
  const { data: token, error: tokErr } = await supabase
    .from("tokens")
    .select(
      "id, clinic_id, customer_id, token_no, leave_by_at, leave_now, last_notified_leave_by_at, last_notified_leave_now"
    )
    .eq("id", tokenId)
    .single();

  if (tokErr || !token) {
    console.log(`[sendLeaveByPush] Token not found for id: ${tokenId}`);
    return false;
  }

  // Load customer fcm_token
  const { data: customer } = await supabase
    .from("customers")
    .select("fcm_token")
    .eq("id", token.customer_id)
    .single();

  if (!customer?.fcm_token) {
    // Skip silently if no fcm_token (web card remains fallback)
    console.log(`[sendLeaveByPush] Customer has no fcm_token; skipped push for token #${token.token_no}`);
    return false;
  }

  // Load clinic name
  const { data: clinic } = await supabase
    .from("clinics")
    .select("name")
    .eq("id", token.clinic_id)
    .single();

  const clinicName = clinic?.name || "the clinic";

  let title: string;
  let body: string;

  if (token.leave_now) {
    title = "Leave now";
    body = `Leave now for your appointment at ${clinicName}`;
  } else {
    title = "Leave-by time updated";
    const formattedTime = token.leave_by_at
      ? formatLocalTime(token.leave_by_at)
      : "soon";
    body = `Leave by ${formattedTime} for ${clinicName}`;
  }

  console.log(`[sendLeaveByPush] Attempting push dispatch: "${title}" for token #${token.token_no}`);

  const result = await sendPush(
    customer.fcm_token,
    title,
    body,
    {
      tokenId: token.id,
      clinicId: token.clinic_id,
      leaveNow: String(token.leave_now),
    },
    token.customer_id
  );

  if (result.ok) {
    await supabase
      .from("tokens")
      .update({
        last_notified_leave_by_at: token.leave_by_at || new Date().toISOString(),
        last_notified_leave_now: token.leave_now ? true : token.last_notified_leave_now,
      } as Record<string, unknown>)
      .eq("id", token.id);
    return true;
  }

  return false;
}

/**
 * Sends a delay push notification for a specific token when predicted_serve_at
 * gets pushed significantly later after the patient was already told leave_now.
 * Same guard pattern as sendLeaveByPush (skips silently if no fcm_token).
 * On send, sets last_delay_message and last_delay_notified_at on the token row.
 */
export async function sendDelayPush(tokenId: string): Promise<boolean> {
  const supabase = createServerClient();

  // Load token details
  const { data: token, error: tokErr } = await supabase
    .from("tokens")
    .select("id, clinic_id, customer_id, token_no")
    .eq("id", tokenId)
    .single();

  if (tokErr || !token) {
    console.log(`[sendDelayPush] Token not found for id: ${tokenId}`);
    return false;
  }

  // Load customer fcm_token
  const { data: customer } = await supabase
    .from("customers")
    .select("fcm_token")
    .eq("id", token.customer_id)
    .single();

  if (!customer?.fcm_token) {
    console.log(
      `[sendDelayPush] Customer has no fcm_token; skipped delay push for token #${token.token_no}`
    );
    return false;
  }

  const title = "No rush";
  const body =
    "Your wait got a bit longer — we'll let you know when it's really time to leave.";

  console.log(
    `[sendDelayPush] Attempting delay push dispatch: "${title}" for token #${token.token_no}`
  );

  const result = await sendPush(
    customer.fcm_token,
    title,
    body,
    {
      tokenId: token.id,
      clinicId: token.clinic_id,
      isDelay: "true",
    },
    token.customer_id
  );

  if (result.ok) {
    await supabase
      .from("tokens")
      .update({
        last_delay_message: body,
        last_delay_notified_at: new Date().toISOString(),
      } as Record<string, unknown>)
      .eq("id", token.id);
    return true;
  }

  return false;
}
