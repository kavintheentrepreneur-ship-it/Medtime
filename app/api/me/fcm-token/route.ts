// POST /api/me/fcm-token — Save FCM token for push notifications (Phase 4)
import { NextResponse } from "next/server";
import { readSession } from "@/lib/session";
import { createServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const customerId = readSession(request);
  if (!customerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "token is required" }, { status: 400 });
  }

  const payload = body as Record<string, unknown>;
  const rawToken = payload.token ?? payload.fcm_token;

  if (typeof rawToken !== "string" || rawToken.trim().length === 0) {
    return NextResponse.json({ error: "Invalid FCM token" }, { status: 400 });
  }

  const supabase = createServerClient();
  const { error } = await supabase
    .from("customers")
    .update({ fcm_token: rawToken.trim() } as Record<string, unknown>)
    .eq("id", customerId);

  if (error) {
    return NextResponse.json({ error: "Failed to save FCM token" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
