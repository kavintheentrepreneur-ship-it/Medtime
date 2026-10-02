import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  let dbOk = false;

  try {
    const supabase = createServerClient();
    const { data, error } = await supabase
      .from("clinics")
      .select("id")
      .limit(1);

    if (!error && Array.isArray(data)) {
      dbOk = true;
    }
  } catch {
    dbOk = false;
  }

  return NextResponse.json({
    ok: true,
    db: dbOk,
  });
}
