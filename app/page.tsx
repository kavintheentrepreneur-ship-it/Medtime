import Link from "next/link";
import { cookies } from "next/headers";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/session";
import { createServerClient } from "@/lib/supabase/server";

export default async function HomePage() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const customerId = sessionCookie ? verifySessionToken(sessionCookie) : null;

  let customer: { id: string; name: string; email?: string | null } | null = null;
  if (customerId) {
    try {
      const supabase = createServerClient();
      const { data } = await supabase
        .from("customers")
        .select("id, name, email")
        .eq("id", customerId)
        .maybeSingle();
      customer = data;
    } catch {
      // Fallback gracefully if database lookup fails
    }
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[calc(100vh-6rem)] py-8 text-center animate-in fade-in duration-300">
      <div
        className="w-16 h-16 flex items-center justify-center font-bold text-2xl mb-6 bg-[var(--surface)] text-[var(--ink)]"
        style={{ border: "var(--border)", borderRadius: "var(--radius)" }}
      >
        M
      </div>

      <h1 className="text-3xl font-bold tracking-tight text-[var(--ink)] mb-3">
        {customer?.name ? `Welcome back, ${customer.name}` : "Welcome to MedTime"}
      </h1>

      <p className="text-[var(--muted)] text-sm max-w-xs mb-8">
        Smart queue management with accurate leave-by times so you never sit in crowded waiting rooms.
      </p>

      <div className="w-full space-y-3">
        <Link
          href="/clinics"
          className="flex items-center justify-center w-full py-4 px-4 bg-[var(--ink)] text-[var(--surface)] font-medium text-sm transition-opacity hover:opacity-80 active:scale-[0.99] cursor-pointer"
          style={{ borderRadius: "var(--radius)" }}
        >
          Book a token
        </Link>

        <Link
          href="/track"
          className="flex items-center justify-center w-full py-4 px-4 bg-[var(--surface)] text-[var(--ink)] font-medium text-sm transition-opacity hover:opacity-80 active:scale-[0.99] cursor-pointer"
          style={{ border: "var(--border)", borderRadius: "var(--radius)" }}
        >
          Track my token
        </Link>

        <Link
          href="/clinic"
          className="flex items-center justify-center w-full py-3 px-4 bg-transparent text-[var(--muted)] hover:text-[var(--ink)] font-medium text-xs transition-colors"
        >
          Clinic staff login
        </Link>
      </div>

      <div
        className="mt-10 pt-6 w-full flex items-center justify-center gap-6 text-xs text-[var(--muted)]"
        style={{ borderTop: "var(--border)" }}
      >
        {!customer && (
          <Link href="/signup" className="hover:text-[var(--ink)] transition-colors">
            Sign in
          </Link>
        )}
        <Link href="/clinics" className="hover:text-[var(--ink)] transition-colors">
          Clinics
        </Link>
      </div>
    </div>
  );
}
