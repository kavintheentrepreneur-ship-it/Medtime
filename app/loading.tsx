export default function Loading() {
  return (
    <div className="py-20 text-center space-y-4">
      <div className="w-10 h-10 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto" />
      <div className="space-y-1">
        <p className="text-sm font-semibold text-slate-700">Loading Medtime...</p>
        <p className="text-xs text-slate-400">Fetching real-time clinic queue data</p>
      </div>
    </div>
  );
}
