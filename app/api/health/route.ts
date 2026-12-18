import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 10;

export async function GET() {
  let dbOk = false;
  let dbError: string | null = null;
  let clinicCount = 0;

  try {
    const supabase = createServerClient();
    const { data, error } = await supabase
      .from("clinics")
      .select("id")
      .limit(1);

    if (!error && Array.isArray(data)) {
      dbOk = true;
      clinicCount = data.length;
    } else if (error) {
      dbError = error.message;
    }
  } catch (err) {
    dbError =
      err instanceof Error ? err.message : "Unknown database connection error";
  }

  const status = dbOk ? 200 : 503;

  return NextResponse.json(
    {
      ok: dbOk,
      db: dbOk,
      ...(dbError && { db_error: dbError }),
      clinics_found: clinicCount,
      timestamp: new Date().toISOString(),
      env_check: {
        supabase_url: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
        supabase_anon_key: !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
        service_role_key: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
        session_secret: !!process.env.SESSION_SECRET,
      },
    },
    { status }
  );
}
