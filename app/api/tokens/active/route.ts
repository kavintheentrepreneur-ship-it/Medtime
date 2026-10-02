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
  const { data: userTokens, error: tokErr } = await supabase
    .from("tokens")
    .select("id, clinic_id, customer_id, token_date, token_no, status, predicted_serve_at, leave_by_at, leave_now, created_at")
    .eq("customer_id", customerId)
    .eq("token_date", today)
    .order("token_no", { ascending: true });

  if (tokErr || !userTokens) {
    return NextResponse.json({ error: "Failed to fetch active tokens" }, { status: 500 });
  }

  if (userTokens.length === 0) {
    return NextResponse.json({ tokens: [] });\n  }\n\n  // Get unique clinic IDs\n  const clinicIds = Array.from(new Set(userTokens.map((t) => t.clinic_id)));\n\n  // Fetch clinic details\n  const { data: clinics } = await supabase\n    .from(\"clinics\")\n    .select(\"id, name\")\n    .in(\"id\", clinicIds);\n\n  const clinicNameMap = new Map<string, string>();\n  for (const c of clinics || []) {\n    clinicNameMap.set(c.id, c.name);\n  }\n\n  // Fetch day status for these clinics\n  const { data: dayStatuses } = await supabase\n    .from(\"clinic_day_status\")\n    .select(\"clinic_id, current_token_no, doctor_not_arrived\")\n    .eq(\"status_date\", today)\n    .in(\"clinic_id\", clinicIds);\n\n  const statusMap = new Map<\n    string,\n    { current_token_no: number; doctor_not_arrived: boolean }\n  >();\n  for (const s of dayStatuses || []) {\n    statusMap.set(s.clinic_id, {\n      current_token_no: s.current_token_no,\n      doctor_not_arrived: s.doctor_not_arrived,\n    });\n  }\n\n  // Calculate patients ahead for each token\n  const activeTokens: ActiveTokenInfo[] = [];\n\n  for (const tok of userTokens) {\n    const clinicStatus = statusMap.get(tok.clinic_id) || {\n      current_token_no: 0,\n      doctor_not_arrived: false,\n    };\n\n    let patientsAhead = 0;\n    if (tok.status === \"waiting\") {\n      const { count } = await supabase\n        .from(\"tokens\")\n        .select(\"*\", { count: \"exact\", head: true })\n        .eq(\"clinic_id\", tok.clinic_id)\n        .eq(\"token_date\", today)\n        .eq(\"status\", \"waiting\")\n        .lt(\"token_no\", tok.token_no);\n\n      patientsAhead = count ?? 0;\n    }\n\n    activeTokens.push({\n      id: tok.id,\n      clinic_id: tok.clinic_id,\n      customer_id: tok.customer_id,\n      token_date: tok.token_date,\n      token_no: tok.token_no,\n      status: tok.status,\n      predicted_serve_at: tok.predicted_serve_at,\n      leave_by_at: tok.leave_by_at,\n      leave_now: tok.leave_now,\n      created_at: tok.created_at,\n      clinic_name: clinicNameMap.get(tok.clinic_id) || \"Clinic\",\n      current_token_no: clinicStatus.current_token_no,\n      doctor_not_arrived: clinicStatus.doctor_not_arrived,\n      patients_ahead: patientsAhead,\n    });\n  }\n\n  return NextResponse.json({ tokens: activeTokens });\n}\n