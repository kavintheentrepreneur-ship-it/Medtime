import Link from "next/link";

export default function HomePage() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[calc(100vh-6rem)] py-8 text-center">
      <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center text-3xl font-black mb-6 shadow-sm">
        Q
      </div>

      <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 mb-3">
        Welcome to ClinicQ
      </h1>

      <p className="text-slate-600 text-sm max-w-xs mb-8">
        Smart queue management with accurate leave-by times so you never sit in crowded waiting rooms.
      </p>

      <div className="w-full space-y-3">
        <Link
          href="/clinics"
          className="flex items-center justify-center w-full py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-base shadow-sm transition active:scale-[0.99] cursor-pointer"
        >
          Book a token
        </Link>

        <Link
          href="/track"
          className="flex items-center justify-center w-full py-3.5 px-4 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-semibold text-base border border-slate-300 shadow-xs transition active:scale-[0.99] cursor-pointer"
        >
          Track My Token
        </Link>

        <Link
          href="/clinic"
          className="flex items-center justify-center w-full py-3 px-4 rounded-xl bg-transparent hover:bg-slate-100 text-slate-500 font-medium text-xs transition"
        >
          Clinic staff login →
        </Link>
      </div>

      <div className="mt-10 pt-6 border-t border-slate-200 w-full flex items-center justify-around text-xs text-slate-400">
        <Link href="/signup" className="hover:text-slate-600 transition">
          Sign Up / Login
        </Link>
        <span>•</span>
        <Link href="/clinics" className="hover:text-slate-600 transition">
          Clinics
        </Link>
        <span>•</span>
        <Link href="/api/health" className="hover:text-slate-600 transition">
          API Health
        </Link>
      </div>
    </div>
  );
}
