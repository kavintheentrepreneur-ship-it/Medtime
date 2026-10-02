"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function handleAuth() {
      try {
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) {
          throw sessionError;
        }

        if (session) {
          const res = await fetch("/api/auth/google-session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ access_token: session.access_token }),
          });

          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || "Failed to establish user session");
          }

          if (data.customer?.home_lat !== null && data.customer?.home_lng !== null) {
            router.replace("/clinics");
          } else {
            router.replace("/signup?step=profile");
          }
          return;
        }

        // Listen for auth state change in case PKCE exchange completes asynchronously
        const { data: authListener } = supabase.auth.onAuthStateChange(
          async (_event, currentSession) => {
            if (currentSession && mounted) {
              const res = await fetch("/api/auth/google-session", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ access_token: currentSession.access_token }),
              });
              const data = await res.json();
              if (res.ok) {
                if (data.customer?.home_lat !== null && data.customer?.home_lng !== null) {
                  router.replace("/clinics");
                } else {
                  router.replace("/signup?step=profile");
                }
              } else {
                setError(data.error || "Failed to link user profile");
              }
            }
          }
        );

        return () => {
          authListener.subscription.unsubscribe();
        };
      } catch (err: unknown) {
        if (mounted) {
          setError(err instanceof Error ? err.message : "Authentication error");
        }
      }
    }

    handleAuth();

    return () => {
      mounted = false;
    };
  }, [router]);

  return (
    <div className="flex flex-col items-center justify-center min-h-[50vh] text-center p-6">
      {error ? (
        <div className="bg-red-50 text-red-700 border border-red-200 rounded-xl p-6 max-w-sm">
          <p className="font-semibold text-lg mb-2">Authentication Failed</p>
          <p className="text-sm mb-4">{error}</p>
          <button
            onClick={() => router.push("/signup")}
            className="px-4 py-2 bg-red-600 text-white font-medium rounded-lg text-sm hover:bg-red-700"
          >
            Return to Sign In
          </button>
        </div>
      ) : (
        <div className="flex flex-col items-center space-y-4">
          <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-600 font-medium">Completing Google Sign In...</p>
        </div>
      )}
    </div>
  );
}
