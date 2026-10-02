// POST /api/nurse/doctor-status — Toggle doctor not arrived (Phase 4)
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

  const { clinic_id, pin, doctor_not_arrived } = body as {
    clinic_id?: string;
    pin?: string;
    doctor_not_arrived?: boolean;
  };

  if (!clinic_id || !UUID_REGEX.test(clinic_id)) {
    return NextResponse.json({ error: "Invalid clinic_id" }, { status: 400 });
  }

  const expectedPin = process.env.NURSE_PIN || "1234";
  if (pin !== expectedPin) {
    return NextResponse.json({ error: "Invalid PIN" }, { status: 403 });
  }

  if (typeof doctor_not_arrived !== "boolean") {
    return NextResponse.json(
      { error: "doctor_not_arrived (boolean) is required" },
      { status: 400 }
    );
  }

  const supabase = createServerClient();
  const today = getTodayDateString();

  const { error } = await supabase
    .from("clinic_day_status")
    .update({
      doctor_not_arrived,
      updated_at: new Date().toISOString(),
    })
    .eq("clinic_id", clinic_id)
    .eq("status_date", today);

  if (error) {
    return NextResponse.json(
      { error: "Failed to update doctor status" },
      { status: 500 }
    );
  }

  // Recalculate predictions before responding
  await recalcClinicDay(clinic_id, today);

  return NextResponse.json({ ok: true, doctor_not_arrived });
}
