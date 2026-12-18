export default function Loading() {
  return (
    <div className="space-y-8 animate-pulse" aria-hidden="true">
      <div
        className="overflow-hidden"
        style={{
          border: "var(--border)",
          borderRadius: "var(--radius)",
          backgroundColor: "var(--surface)",
        }}
      >
        {/* Hero Block Skeleton */}
        <div className="px-6 py-12 flex flex-col items-center justify-center space-y-3 bg-[var(--paper)]">
          <div
            className="h-4 w-44 bg-[rgba(18,22,29,0.08)]"
            style={{ borderRadius: "var(--radius)" }}
          />
          <div
            className="h-20 w-48 bg-[rgba(18,22,29,0.12)] my-2"
            style={{ borderRadius: "var(--radius)" }}
          />
          <div
            className="h-4 w-12 bg-[rgba(18,22,29,0.08)]"
            style={{ borderRadius: "var(--radius)" }}
          />
        </div>

        <div style={{ height: "1px", backgroundColor: "rgba(18,22,29,0.08)" }} />

        {/* Info Rows Skeleton */}
        <div className="p-6 space-y-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex justify-between items-center">
              <div
                className="h-4 w-24 bg-[rgba(18,22,29,0.06)]"
                style={{ borderRadius: "var(--radius)" }}
              />
              <div
                className="h-4 w-16 bg-[rgba(18,22,29,0.08)]"
                style={{ borderRadius: "var(--radius)" }}
              />
            </div>
          ))}
          <div className="pt-6">
            <div
              className="h-10 w-full bg-[rgba(18,22,29,0.06)]"
              style={{ borderRadius: "var(--radius)" }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
