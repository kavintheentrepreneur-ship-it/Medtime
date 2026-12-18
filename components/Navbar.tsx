"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";

import { supabase } from "@/lib/supabase/client";
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase/client";

interface CustomerUser {
  id: string;
  name: string;
}

export default function Navbar() {
  const router = useRouter();
  const pathname = usePathname();
  const [customer, setCustomer] = useState<CustomerUser | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    // Re-check authentication on pathname change
    fetch("/api/me")
      .then((res) => {
        if (res.ok) return res.json();
        return null;
      })
      .then((data) => {
        if (data && data.customer) {
          setCustomer(data.customer);
        } else {
          setCustomer(null);
        }
      })
      .catch(() => setCustomer(null));
  }, [pathname]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await signOut(auth).catch(() => {});
      await supabase.auth.signOut().catch(() => {});
      await fetch("/api/auth/logout", { method: "POST" });
      setCustomer(null);
      router.push("/");
      router.refresh();
    } catch (err) {
      console.error("Logout failed:", err);
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <header className="sticky top-0 z-50 bg-[var(--paper)]" style={{ borderBottom: "var(--border)" }}>
      <div className="max-w-md mx-auto px-4 h-16 flex items-center justify-between">
        <Link
          href="/"
          className="font-bold text-lg text-[var(--ink)] tracking-tight hover:opacity-80 transition-opacity"
        >
          MedTime
        </Link>

        <div className="flex items-center space-x-3 text-sm">
          {customer ? (
            <div className="flex items-center space-x-3">
              <span className="text-[var(--muted)] font-medium truncate max-w-[120px]">
                {customer.name}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="text-[var(--ink)] font-medium hover:opacity-70 transition-opacity cursor-pointer"
              >
                {loggingOut ? "..." : "Sign out"}
              </button>
            </div>
          ) : (
            <Link
              href="/signup"
              className="text-[var(--ink)] font-medium hover:opacity-70 transition-opacity"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
