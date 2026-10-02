import { NextResponse } from "next/server";
import { readSession } from "@/lib/session";
import { createServerClient } from "@/lib/supabase/server";
import { getTodayDateString } from "@/lib/date";
import type { ClinicSession, ClinicWithSessions } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const customerId = readSession(request);
  if (!customerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createServerClient();
  const today = getTodayDateString();

  // Fetch all clinics
  const { data: clinics, error: clinicsErr } = await supabase
    .from("clinics")
    .select("id, name, address, lat, lng, created_at")
    .order("name", { ascending: true });

  if (clinicsErr || !clinics) {
    return NextResponse.json({ error: "Failed to fetch clinics" }, { status: 500 });
  }

  // Fetch sessions scheduled for today
  const { data: sessions, error: sessErr } = await supabase
    .from("clinic_sessions")
    .select("id, clinic_id, session_date, start_time, end_time, created_at")
    .eq("session_date", today)
    .order("start_time", { ascending: true });

  if (sessErr) {
    return NextResponse.json({ error: "Failed to fetch clinic sessions" }, { status: 500 });
  }

  const allSessions: ClinicSession[] = sessions || [];

  const clinicsWithSessions: ClinicWithSessions[] = clinics.map((clinic) => {
    const clinicSessions = allSessions.filter((s) => s.clinic_id === clinic.id);
    return {
      ...clinic,
      sessions: clinicSessions,
      has_sessions_today: clinicSessions.length > 0,
    };
  });

  return NextResponse.json({
    clinics: clinicsWithSessions,
    date: today,
  });
}
