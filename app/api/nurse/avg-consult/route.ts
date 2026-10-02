// POST /api/nurse/avg-consult — Update average consultation time (Phase 4)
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
    return NextResponse.json(
      { error: "clinic_id required" },
      { status: 400 }
    );
  }

  const { clinic_id, pin, avg_consult_minutes } = body as {
    clinic_id?: string;
    pin?: string;
    avg_consult_minutes?: number;
  };

  if (!clinic_id || !UUID_REGEX.test(clinic_id)) {
    return NextResponse.json({ error: "Invalid clinic_id" }, { status: 400 });
  }

  const expectedPin = process.env.NURSE_PIN || "1234";
  if (pin !== expectedPin) {
    return NextResponse.json({ error: "Invalid PIN" }, { status: 403 });
  }

  if (
    typeof avg_consult_minutes !== "number" ||
    avg_consult_minutes < 1 ||
    avg_consult_minutes > 120
  ) {
    return NextResponse.json(
      { error: "avg_consult_minutes must be 1–120" },
      { status: 400 }
    );
  }

  const supabase = createServerClient();
  const today = getTodayDateString();

  const { error } = await supabase
    .from("clinic_day_status")
    .update({
      avg_consult_minutes,
      updated_at: new Date().toISOString(),
    })
    .eq("clinic_id", clinic_id)
    .eq("status_date", today);

  if (error) {
    return NextResponse.json(
      { error: "Failed to update avg consult time" },
      { status: 500 }
    );
  }

  // Recalculate predictions before responding
  await recalcClinicDay(clinic_id, today);

  return NextResponse.json({ ok: true, avg_consult_minutes });
}
