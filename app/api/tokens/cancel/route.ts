// POST /api/tokens/cancel — Customer token cancellation route (Phase 5)
import { NextResponse } from "next/server";
import { readSession } from "@/lib/session";
import { createServerClient } from "@/lib/supabase/server";
import { recalcClinicDay } from "@/lib/predict";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

  if (!body || typeof body !== "object" || !("token_id" in body)) {
    return NextResponse.json({ error: "token_id is required" }, { status: 400 });
  }

  const { token_id } = body as { token_id?: unknown };
  if (typeof token_id !== "string" || !UUID_REGEX.test(token_id)) {
    return NextResponse.json({ error: "Invalid token_id UUID" }, { status: 400 });
  }

  const supabase = createServerClient();

  // Load the token to verify ownership and current status
  const { data: token, error: tokErr } = await supabase
    .from("tokens")
    .select("id, clinic_id, customer_id, token_date, token_no, status")
    .eq("id", token_id)
    .maybeSingle();

  // Return 404 whether not found OR owned by another customer (do NOT leak existence)
  if (tokErr || !token || token.customer_id !== customerId) {
    return NextResponse.json({ error: "Token not found" }, { status: 404 });
  }

  // Only allowed when status is 'waiting'
  if (token.status !== "waiting") {
    const messages: Record<string, string> = {
      finished: "This appointment has already been completed.",
      cancelled: "This token has already been cancelled.",
      no_show: "This token was marked as no-show.",
    };
    return NextResponse.json(
      {
        error: "CANNOT_CANCEL",
        message:
          messages[token.status] ||
          `Cannot cancel token with status '${token.status}'. Only waiting tokens can be cancelled.`,
      },
      { status: 409 }
    );
  }

  // Update status to 'cancelled'
  const { data: updatedToken, error: updateErr } = await supabase
    .from("tokens")
    .update({ status: "cancelled" } as Record<string, unknown>)
    .eq("id", token.id)
    .select()
    .single();

  if (updateErr || !updatedToken) {
    return NextResponse.json(
      { error: "Failed to cancel token" },
      { status: 500 }
    );
  }

  // Recalculate queue so patients behind this token get updated predictions
  // Never let recalc or push failure block the cancel response
  try {
    await recalcClinicDay(token.clinic_id, token.token_date);
  } catch (recalcErr: unknown) {
    console.error("[POST /api/tokens/cancel] Recalc error:", recalcErr);
  }

  return NextResponse.json({ token: updatedToken });
}
