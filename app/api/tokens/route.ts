import { NextResponse } from "next/server";
import { readSession } from "@/lib/session";
import { createServerClient } from "@/lib/supabase/server";
import { getTodayDateString } from "@/lib/date";
import { recalcClinicDay } from "@/lib/predict";

export const dynamic = "force-dynamic";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

  if (!body || typeof body !== "object" || !("clinic_id" in body)) {
    return NextResponse.json({ error: "clinic_id is required" }, { status: 400 });
  }

  const { clinic_id } = body as { clinic_id?: unknown };

  if (typeof clinic_id !== "string" || !UUID_REGEX.test(clinic_id)) {
    return NextResponse.json({ error: "Invalid clinic_id UUID" }, { status: 400 });
  }

  const supabase = createServerClient();

  // Verify that the customer has a saved home location
  const { data: customer, error: custErr } = await supabase
    .from("customers")
    .select("home_lat, home_lng")
    .eq("id", customerId)
    .maybeSingle();

  if (
    custErr ||
    !customer ||
    customer.home_lat === null ||
    customer.home_lng === null
  ) {
    return NextResponse.json(
      {
        error: "LOCATION_REQUIRED",
        message: "Home location is required before booking a token.",
      },
      { status: 400 }
    );
  }

  const today = getTodayDateString();

  // Call Postgres function book_token
  const { data: token, error: rpcErr } = await supabase.rpc("book_token", {
    p_clinic_id: clinic_id,
    p_customer_id: customerId,
    p_date: today,
  });

  if (rpcErr) {
    const errorMsg = rpcErr.message || "";
    if (errorMsg.includes("ALREADY_BOOKED")) {
      return NextResponse.json(
        {
          error: "ALREADY_BOOKED",
          message: "You already have an active waiting token for this clinic today.",
        },
        { status: 409 }
      );
    }

    if (errorMsg.includes("NO_SESSIONS_TODAY")) {
      return NextResponse.json(
        {
          error: "NO_SESSIONS_TODAY",
          message: "No clinic sessions are scheduled for this clinic today.",
        },
        { status: 422 }
      );
    }

    return NextResponse.json(
      { error: errorMsg || "Failed to book token" },
      { status: 500 }
    );
  }

  // Recalculate predictions for the clinic queue before responding
  await recalcClinicDay(clinic_id, today);

  return NextResponse.json({ token }, { status: 201 });
}
