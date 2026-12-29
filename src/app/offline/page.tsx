import Link from "next/link";
import { WifiOff } from "lucide-react";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export default function OfflineFallbackPage() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-[var(--ll-bg)] px-4 py-12 text-[var(--ll-text)]">
      <div className="fixed top-4 right-4 z-30">
        <ThemeSwitcher compact />
      </div>
      <Card className="w-full max-w-md border-blue-200 dark:border-purple-500/35">
        <CardHeader className="flex flex-col items-center gap-3 text-center">
          <div className="ll-logo-badge flex h-12 w-12 items-center justify-center rounded-2xl">
            <WifiOff className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            You Are Currently Offline
          </h1>
          <p className="text-xs text-slate-600 dark:text-[#c7b8e8]">
            LocalLoop keeps your installed app working offline for visited
            dashboards and queues POS bills locally until internet returns.
          </p>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-700 dark:border-purple-500/25 dark:bg-[#161026] dark:text-[#dfd2f2]">
            <p className="font-semibold text-slate-900 dark:text-white">
              Available Offline Shortcuts:
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link
                href="/vendor/pos"
                className="rounded-lg bg-blue-600/10 px-2.5 py-1 font-medium text-blue-700 hover:bg-blue-600/20 dark:bg-purple-500/25 dark:text-yellow-300 dark:hover:bg-purple-500/40"
              >
                Vendor POS
              </Link>
              <Link
                href="/employee/pos"
                className="rounded-lg bg-blue-600/10 px-2.5 py-1 font-medium text-blue-700 hover:bg-blue-600/20 dark:bg-purple-500/25 dark:text-yellow-300 dark:hover:bg-purple-500/40"
              >
                Employee POS
              </Link>
              <Link
                href="/customer"
                className="rounded-lg bg-orange-500/15 px-2.5 py-1 font-medium text-orange-700 hover:bg-orange-500/25 dark:bg-yellow-500/20 dark:text-yellow-300 dark:hover:bg-yellow-500/35"
              >
                Customer Wallet
              </Link>
              <Link
                href="/admin"
                className="rounded-lg bg-blue-600/10 px-2.5 py-1 font-medium text-blue-700 hover:bg-blue-600/20 dark:bg-purple-500/25 dark:text-purple-200 dark:hover:bg-purple-500/40"
              >
                Super Admin
              </Link>
            </div>
          </div>
          <Link
            href="/"
            className="ll-cta-primary flex h-9 w-full items-center justify-center rounded-lg font-semibold"
          >
            Reconnect &amp; Retry
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
