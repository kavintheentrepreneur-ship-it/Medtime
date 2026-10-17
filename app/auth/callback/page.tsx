"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * /auth/callback — fallback redirect page.
 *
 * This app uses Firebase Auth with signInWithPopup (no redirect flow).
 * If a user lands here (e.g. via an old bookmark), redirect them to /signup
 * so they can sign in through the normal popup flow.
 */
export default function AuthCallbackPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/signup");
  }, [router]);

  return (
    <div className="flex flex-col items-center justify-center min-h-[50vh] text-center p-6">
      <div className="flex flex-col items-center space-y-4">
        <div className="w-10 h-10 border-4 border-t-transparent rounded-full animate-spin" style={{ borderColor: "var(--ink)", borderTopColor: "transparent" }} />
        <p className="text-[var(--muted)] font-medium">Redirecting...</p>
      </div>
    </div>
  );
}
