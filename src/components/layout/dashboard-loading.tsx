export function DashboardLoadingSkeleton({ label }: { label: string }) {
  return (
    <div className="min-h-screen bg-[var(--ll-bg)] p-6 text-[var(--ll-text)]">
      <div className="mx-auto max-w-6xl space-y-6 animate-pulse">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-purple-500/25 dark:bg-[#100b1a]">
          <div className="space-y-2">
            <div className="h-5 w-48 rounded bg-blue-200/70 dark:bg-purple-500/25" />
            <div className="h-3.5 w-72 rounded bg-slate-200 dark:bg-purple-400/20" />
          </div>
          <span className="rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-medium text-orange-700 dark:border-yellow-400/35 dark:bg-yellow-500/15 dark:text-yellow-300">
            Loading {label}...
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-24 rounded-2xl border border-slate-200 bg-white p-4 dark:border-purple-500/25 dark:bg-[#100b1a]"
            >
              <div className="h-3 w-24 rounded bg-slate-200 dark:bg-purple-400/20" />
              <div className="mt-4 h-7 w-20 rounded bg-blue-200/70 dark:bg-yellow-400/25" />
            </div>
          ))}
        </div>

        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-purple-500/25 dark:bg-[#100b1a]">
          <div className="h-4 w-56 rounded bg-blue-200/70 dark:bg-purple-500/25" />
          <div className="h-12 w-full rounded-xl bg-slate-100 dark:bg-purple-400/10" />
          <div className="h-12 w-full rounded-xl bg-slate-100 dark:bg-purple-400/10" />
          <div className="h-12 w-full rounded-xl bg-slate-100 dark:bg-purple-400/10" />
        </div>
      </div>
    </div>
  );
}
