// POST /api/cron/check-leave-now — Time-based safety-net cron (Phase 4)
import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { sendLeaveByPush } from "@/lib/push";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const xCronSecret = request.headers.get("x-cron-secret");
  const authHeader = request.headers.get("authorization");
  const bearerToken = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : null;

  const providedSecret = xCronSecret || bearerToken;

  if (!cronSecret || providedSecret !== cronSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createServerClient();
  const nowIso = new Date().toISOString();

  // Find waiting tokens whose leave_by_at has arrived/passed and haven't been notified of leave_now
  const { data: dueTokens, error } = await supabase
    .from("tokens")
    .select("id, leave_now")
    .eq("status", "waiting")
    .not("leave_by_at", "is", null)
    .lte("leave_by_at", nowIso)
    .eq("last_notified_leave_now", false);

  if (error || !dueTokens) {
    return NextResponse.json(
      { error: "Failed to query pending tokens" },
      { status: 500 }
    );
  }

  let notifiedCount = 0;

  for (const token of dueTokens) {
    // Ensure leave_now is true on the token row
    if (!token.leave_now) {
      await supabase
        .from("tokens")
        .update({ leave_now: true } as Record<string, unknown>)
        .eq("id", token.id);
    }

    const sent = await sendLeaveByPush(token.id);
    if (sent) {
      notifiedCount++;
    }

    // Set last_notified_leave_now = true
    await supabase
      .from("tokens")
      .update({ last_notified_leave_now: true } as Record<string, unknown>)
      .eq("id", token.id);
  }

  return NextResponse.json({
    ok: true,
    total_due: dueTokens.length,
    notified_count: notifiedCount,
  });
}
