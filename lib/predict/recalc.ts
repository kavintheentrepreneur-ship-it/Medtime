// lib/predict/recalc.ts — Sequential clinic queue recalculation (Phase 4)
import "server-only";

import { createServerClient } from "@/lib/supabase/server";
import { getTodayDateString } from "@/lib/date";
import { predictForToken } from "./predict";
import { sendLeaveByPush } from "@/lib/push";

/**
 * Recalculates predictions for all waiting tokens of a clinic for the given date.
 * Tokens are evaluated sequentially by token_no ascending so that each token's
 * prediction can correctly depend on the previous token's stored serve time.
 *
 * For every token where changed is true, calls sendLeaveByPush(tokenId).
 */
export async function recalcClinicDay(
  clinicId: string,
  date?: string
): Promise<void> {
  const tokenDate = date || getTodayDateString();
  const supabase = createServerClient();

  const { data: waitingTokens, error } = await supabase
    .from("tokens")
    .select("id")
    .eq("clinic_id", clinicId)
    .eq("token_date", tokenDate)
    .eq("status", "waiting")
    .order("token_no", { ascending: true });

  if (error || !waitingTokens || waitingTokens.length === 0) {
    return;
  }

  for (const tok of waitingTokens) {
    try {
      const { changed } = await predictForToken(tok.id);
      if (changed) {
        await sendLeaveByPush(tok.id);
      }
    } catch {
      // Never let an individual token prediction failure break the queue
    }
  }
}
