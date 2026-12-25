export function DashboardLoadingSkeleton({ label }: { label: string }) {
  return (
    <div className="min-h-screen bg-[#0d0318] p-6 text-white">
      <div className="mx-auto max-w-6xl space-y-6 animate-pulse">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-pink-500/20 bg-[#140526]/80 p-5">
          <div className="space-y-2">
            <div className="h-5 w-48 rounded bg-pink-500/25" />
            <div className="h-3.5 w-72 rounded bg-purple-400/20" />
          </div>
          <span className="rounded-full border border-pink-500/30 bg-pink-500/15 px-3 py-1 text-xs text-pink-200">
            Loading {label}...
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-24 rounded-2xl border border-pink-500/20 bg-[#140526]/70 p-4"
            >
              <div className="h-3 w-24 rounded bg-purple-400/20" />
              <div className="mt-4 h-7 w-20 rounded bg-pink-500/25" />
            </div>
          ))}
        </div>

        <div className="h-64 rounded-2xl border border-pink-500/20 bg-[#140526]/70 p-5 space-y-3">
          <div className="h-4 w-56 rounded bg-pink-500/25" />
          <div className="h-12 w-full rounded-xl bg-purple-400/10" />
          <div className="h-12 w-full rounded-xl bg-purple-400/10" />
          <div className="h-12 w-full rounded-xl bg-purple-400/10" />
        </div>
      </div>
    </div>
  );
}
