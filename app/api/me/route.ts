import { NextResponse } from "next/server";
import { readSession } from "@/lib/session";
import { createServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const customerId = readSession(request);
  if (!customerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createServerClient();
  const { data: customer, error } = await supabase
    .from("customers")
    .select("id, name, phone, email, transport_mode, home_lat, home_lng, phone_verified")
    .eq("id", customerId)
    .maybeSingle();

  if (error || !customer) {
    return NextResponse.json({ error: "Customer not found" }, { status: 401 });
  }

  return NextResponse.json({ customer });
}

export async function PATCH(request: Request) {
  const customerId = readSession(request);
  if (!customerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const { transport_mode } = body as { transport_mode?: string };
  const validModes = ["walk", "bike", "car", "public_transit"];
  if (transport_mode && !validModes.includes(transport_mode)) {
    return NextResponse.json({ error: "Invalid transport mode" }, { status: 400 });
  }

  const supabase = createServerClient();
  const updateData: Record<string, unknown> = {};
  if (transport_mode) updateData.transport_mode = transport_mode;

  const { data: updatedCustomer, error } = await supabase
    .from("customers")
    .update(updateData)
    .eq("id", customerId)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: "Failed to update profile" }, { status: 500 });
  }

  return NextResponse.json({ customer: updatedCustomer });
}
