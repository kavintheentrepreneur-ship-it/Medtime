import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-20 text-center space-y-5">
      <div className="w-16 h-16 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center text-3xl mx-auto">
        🔍
      </div>

      <div className="space-y-1">
        <h1 className="text-xl font-bold text-slate-900">404 - Page Not Found</h1>
        <p className="text-xs text-slate-500 max-w-xs mx-auto">
          The page or token link you are looking for does not exist or has expired.
        </p>
      </div>

      <div className="pt-2">
        <Link
          href="/"
          className="inline-flex items-center justify-center px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl shadow-xs transition"
        >
          Return to Medtime Home
        </Link>
      </div>
    </div>
  );
}
