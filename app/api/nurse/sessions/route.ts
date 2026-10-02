// POST /api/nurse/sessions — Update daily clinic sessions and recalculate queue (Canonical)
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
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  if (!body || typeof body !== "object" || !("clinic_id" in body)) {
    return NextResponse.json({ error: "clinic_id is required" }, { status: 400 });
  }

  const { clinic_id, sessions, pin } = body as {
    clinic_id?: string;
    sessions?: Array<{ start_time: string; end_time: string }>;
    pin?: string;
  };

  if (!clinic_id || !UUID_REGEX.test(clinic_id)) {
    return NextResponse.json({ error: "Invalid clinic_id" }, { status: 400 });
  }

  const expectedPin = process.env.NURSE_PIN || "1234";
  if (pin && pin !== expectedPin) {
    return NextResponse.json({ error: "Invalid PIN" }, { status: 403 });
  }

  if (!Array.isArray(sessions) || sessions.length === 0) {
    return NextResponse.json(
      { error: "sessions array with start_time and end_time is required" },
      { status: 400 }
    );
  }

  const supabase = createServerClient();
  const today = getTodayDateString();

  // 1. Delete existing sessions for today
  await supabase
    .from("clinic_sessions")
    .delete()
    .eq("clinic_id", clinic_id)
    .eq("session_date", today);

  // 2. Insert new sessions
  const rowsToInsert = sessions.map((s) => ({
    clinic_id,
    session_date: today,
    start_time: s.start_time,
    end_time: s.end_time,
  }));

  const { error: insertErr } = await supabase
    .from("clinic_sessions")
    .insert(rowsToInsert);

  if (insertErr) {
    return NextResponse.json(
      { error: "Failed to update clinic sessions" },
      { status: 500 }
    );
  }

  // 3. Await prediction recalculation before responding
  await recalcClinicDay(clinic_id, today);

  return NextResponse.json({ ok: true, sessions: rowsToInsert });
}
