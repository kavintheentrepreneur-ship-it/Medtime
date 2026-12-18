// POST /api/nurse/finish-token — Mark current token as finished (Phase 4)
// Nurse action: advances the queue, logs consult, triggers prediction recalc.
import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { getTodayDateString } from "@/lib/date";
import { recalcClinicDay } from "@/lib/predict";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body || typeof body !== "object" || !("clinic_id" in body)) {
    return NextResponse.json({ error: "clinic_id required" }, { status: 400 });
  }

  const { clinic_id, pin } = body as {
    clinic_id?: string;
    pin?: string;
  };

  if (!clinic_id || !UUID_REGEX.test(clinic_id)) {
    return NextResponse.json({ error: "Invalid clinic_id" }, { status: 400 });
  }

  // Simple PIN-based nurse auth (configurable per clinic, default "1234")
  const expectedPin = process.env.NURSE_PIN || "1234";
  if (pin !== expectedPin) {
    return NextResponse.json({ error: "Invalid PIN" }, { status: 403 });
  }

  const supabase = createServerClient();
  const today = getTodayDateString();

  // Get current token number
  const { data: dayStatus } = await supabase
    .from("clinic_day_status")
    .select("current_token_no")
    .eq("clinic_id", clinic_id)
    .eq("status_date", today)
    .maybeSingle();

  if (!dayStatus) {
    return NextResponse.json(
      { error: "No active session for this clinic today" },
      { status: 404 }
    );
  }

  const currentTokenNo = dayStatus.current_token_no;

  // Find the next waiting token
  const { data: nextToken } = await supabase
    .from("tokens")
    .select("id, token_no")
    .eq("clinic_id", clinic_id)
    .eq("token_date", today)
    .eq("status", "waiting")
    .gt("token_no", currentTokenNo)
    .order("token_no", { ascending: true })
    .limit(1)
    .maybeSingle();

  // Check whether the token currently being called is actually waiting
  let currentTokenIsWaiting = false;
  if (currentTokenNo > 0) {
    const { data: currentTok } = await supabase
      .from("tokens")
      .select("id, status")
      .eq("clinic_id", clinic_id)
      .eq("token_date", today)
      .eq("token_no", currentTokenNo)
      .maybeSingle();
    currentTokenIsWaiting = currentTok?.status === "waiting";
  }

  // If there is no current waiting token AND no next waiting token, the queue is empty — reject
  if (!currentTokenIsWaiting && !nextToken) {
    return NextResponse.json(
      {
        error: "NO_WAITING_TOKENS",
        message: "No waiting patients in the queue. The queue is already empty.",
      },
      { status: 409 }
    );
  }

  // Mark current token (if any) as finished
  if (currentTokenNo > 0 && currentTokenIsWaiting) {
    await supabase
      .from("tokens")
      .update({ status: "finished" } as Record<string, unknown>)
      .eq("clinic_id", clinic_id)
      .eq("token_date", today)
      .eq("token_no", currentTokenNo)
      .eq("status", "waiting");

    // Log the consult
    await supabase.from("consult_log").insert({
      clinic_id,
      token_date: today,
      token_no: currentTokenNo,
    });
  }

  // Advance to next token — if nextToken exists use it; otherwise keep current (queue now empty)
  const newCurrentNo = nextToken ? nextToken.token_no : currentTokenNo;

  await supabase
    .from("clinic_day_status")
    .update({
      current_token_no: newCurrentNo,
      updated_at: new Date().toISOString(),
    })
    .eq("clinic_id", clinic_id)
    .eq("status_date", today);

  // Recalculate predictions before responding
  await recalcClinicDay(clinic_id, today);

  return NextResponse.json({
    ok: true,
    finished_token_no: currentTokenNo,
    new_current_token_no: newCurrentNo,
    has_next: Boolean(nextToken),
    queue_empty: !nextToken,
  });
}
