import "server-only";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { config } from "@/lib/config";
import type { Database } from "@/lib/types";

/**
 * Server-only Supabase client using the service-role key.
 * Bypasses RLS for secure administrative and backend operations.
 * Never import this file into client components.
 */
export function createServerClient(): SupabaseClient<Database> {
  return createClient<Database>(
    config.supabase.url,
    config.supabase.serviceRoleKey,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }
  );
}
