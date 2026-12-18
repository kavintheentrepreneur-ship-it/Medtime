import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-20 text-center space-y-5 animate-in fade-in duration-300">
      <div className="space-y-1">
        <h1 className="text-xl font-bold text-[var(--ink)]">Page not found</h1>
        <p className="text-sm text-[var(--muted)] max-w-xs mx-auto">
          The page or token link you are looking for does not exist or has expired.
        </p>
      </div>

      <div className="pt-2">
        <Link
          href="/"
          className="inline-flex items-center justify-center py-3 px-6 bg-[var(--ink)] text-[var(--surface)] font-medium text-sm transition-opacity hover:opacity-80 active:scale-[0.99] cursor-pointer"
          style={{ borderRadius: "var(--radius)" }}
        >
          Return to MedTime home
        </Link>
      </div>
    </div>
  );
}
