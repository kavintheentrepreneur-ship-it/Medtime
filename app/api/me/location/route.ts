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
    return NextResponse.json({ error: "Coordinates are required" }, { status: 400 });
  }

  const { lat, lng } = body as { lat?: unknown; lng?: unknown };

  if (
    typeof lat !== "number" ||
    Number.isNaN(lat) ||
    !Number.isFinite(lat) ||
    lat < -90 ||
    lat > 90
  ) {
    return NextResponse.json(
      { error: "Invalid latitude. Must be a finite number between -90 and 90." },
      { status: 400 }
    );
  }

  if (
    typeof lng !== "number" ||
    Number.isNaN(lng) ||
    !Number.isFinite(lng) ||
    lng < -180 ||
    lng > 180
  ) {
    return NextResponse.json(
      { error: "Invalid longitude. Must be a finite number between -180 and 180." },
      { status: 400 }
    );
  }

  const supabase = createServerClient();
  const { error } = await supabase
    .from("customers")
    .update({ home_lat: lat, home_lng: lng })
    .eq("id", customerId);

  if (error) {
    return NextResponse.json({ error: "Failed to update home location" }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    home_lat: lat,
    home_lng: lng,
  });
}
