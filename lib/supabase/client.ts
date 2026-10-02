import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

/**
 * Browser-safe Supabase client using public anonymous key.
 * Only accesses data permitted by RLS policies (empty by default).
 */
export function createBrowserClient(): SupabaseClient<Database> {
  return createClient<Database>(supabaseUrl, supabaseAnonKey);
}

export const supabase: SupabaseClient<Database> = createBrowserClient();
