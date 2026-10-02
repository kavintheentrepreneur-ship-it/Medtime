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
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs">
      <div className="max-w-md mx-auto px-4 h-14 flex items-center justify-between">
        <Link
          href="/"
          className="flex items-center space-x-2 font-bold text-lg text-emerald-600 hover:text-emerald-700 transition"
        >
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 font-extrabold text-base">
            Q
          </span>
          <span>ClinicQ</span>
        </Link>

        <div className="flex items-center space-x-3 text-xs">
          {customer ? (\n            <div className=\"flex items-center space-x-2\">\n              <span className=\"text-slate-600 font-medium truncate max-w-[100px]\">\n                {customer.name}\n              </span>\n              <span className=\"text-slate-300\">|</span>\n              <button\n                type=\"button\"\n                onClick={handleLogout}\n                disabled={loggingOut}\n                className=\"text-slate-500 hover:text-rose-600 font-medium transition cursor-pointer\"\n              >\n                {loggingOut ? \"...\" : \"Logout\"}\n              </button>\n            </div>\n          ) : (\n            <Link\n              href=\"/signup\"\n              className=\"text-slate-600 hover:text-emerald-600 font-medium transition\"\n            >\n              Sign In\n            </Link>\n          )}\n        </div>\n      </div>\n    </header>\n  );\n}\n