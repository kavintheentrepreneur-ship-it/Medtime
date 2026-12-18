import { NextResponse } from "next/server";
import { readSession } from "@/lib/session";
import { createServerClient } from "@/lib/supabase/server";
import { getTodayDateString } from "@/lib/date";
import type { ActiveTokenInfo } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const customerId = readSession(request);
  if (!customerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createServerClient();
  const today = getTodayDateString();

  // Fetch all tokens for this customer for today
  let { data: userTokens, error: tokErr } = await supabase
    .from("tokens")
    .select(
      "id, clinic_id, customer_id, token_date, token_no, status, predicted_serve_at, leave_by_at, leave_now, created_at, last_delay_message, last_delay_notified_at"
    )
    .eq("customer_id", customerId)
    .eq("token_date", today)
    .order("token_no", { ascending: true });

  if (tokErr) {
    // Resilient fallback in case 0005_delay_notify.sql has not been run yet
    const fallback = await supabase
      .from("tokens")
      .select(
        "id, clinic_id, customer_id, token_date, token_no, status, predicted_serve_at, leave_by_at, leave_now, created_at"
      )
      .eq("customer_id", customerId)
      .eq("token_date", today)
      .order("token_no", { ascending: true });
    userTokens = fallback.data
      ? fallback.data.map((t) => ({
          ...t,
          last_delay_message: null,
          last_delay_notified_at: null,
        }))
      : null;
    tokErr = fallback.error;
  }

  if (tokErr || !userTokens) {
    return NextResponse.json({ error: "Failed to fetch active tokens" }, { status: 500 });
  }

  if (userTokens.length === 0) {
    return NextResponse.json({ tokens: [] });
  }

  // Get unique clinic IDs
  const clinicIds = Array.from(new Set(userTokens.map((t) => t.clinic_id)));

  // Fetch clinic details
  const { data: clinics } = await supabase
    .from("clinics")
    .select("id, name")
    .in("id", clinicIds);

  const clinicNameMap = new Map<string, string>();
  for (const c of clinics || []) {
    clinicNameMap.set(c.id, c.name);
  }

  // Fetch day status for these clinics
  const { data: dayStatuses } = await supabase
    .from("clinic_day_status")
    .select("clinic_id, current_token_no, doctor_not_arrived")
    .eq("status_date", today)
    .in("clinic_id", clinicIds);

  const statusMap = new Map<
    string,
    { current_token_no: number; doctor_not_arrived: boolean }
  >();
  for (const s of dayStatuses || []) {
    statusMap.set(s.clinic_id, {
      current_token_no: s.current_token_no,
      doctor_not_arrived: s.doctor_not_arrived,
    });
  }

  // Calculate patients ahead for each token
  const activeTokens: ActiveTokenInfo[] = [];

  for (const tok of userTokens) {
    const clinicStatus = statusMap.get(tok.clinic_id) || {
      current_token_no: 0,
      doctor_not_arrived: false,
    };

    let patientsAhead = 0;
    if (tok.status === "waiting") {
      const { count } = await supabase
        .from("tokens")
        .select("*", { count: "exact", head: true })
        .eq("clinic_id", tok.clinic_id)
        .eq("token_date", today)
        .eq("status", "waiting")
        .lt("token_no", tok.token_no);

      patientsAhead = count ?? 0;
    }

    activeTokens.push({
      id: tok.id,
      clinic_id: tok.clinic_id,
      customer_id: tok.customer_id,
      token_date: tok.token_date,
      token_no: tok.token_no,
      status: tok.status,
      predicted_serve_at: tok.predicted_serve_at,
      leave_by_at: tok.leave_by_at,
      leave_now: tok.leave_now,
      created_at: tok.created_at,
      clinic_name: clinicNameMap.get(tok.clinic_id) || "Clinic",
      current_token_no: clinicStatus.current_token_no,
      doctor_not_arrived: clinicStatus.doctor_not_arrived,
      patients_ahead: patientsAhead,
      last_delay_message: tok.last_delay_message ?? null,
      last_delay_notified_at: tok.last_delay_notified_at ?? null,
    });
  }

  return NextResponse.json({ tokens: activeTokens });
}
