import Link from "next/link";
import { WifiOff } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export default function OfflineFallbackPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#0d0318] px-4 py-12 text-white">
      <Card className="w-full max-w-md border-pink-500/35">
        <CardHeader className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#8e11ba] to-[#e11d74] text-white shadow-lg shadow-pink-600/30">
            <WifiOff className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold">You Are Currently Offline</h1>
          <p className="text-xs text-[#c9b8df]">
            LocalLoop keeps your installed app working offline for visited
            dashboards and queues POS bills locally until internet returns.
          </p>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="rounded-xl border border-pink-500/20 bg-[#120420] p-3 space-y-1.5 text-[#dfd2f2]">
            <p className="font-semibold text-white">Available Offline Shortcuts:</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link
                href="/vendor/pos"
                className="rounded-lg bg-pink-600/30 px-2.5 py-1 font-medium text-white hover:bg-pink-600/50"
              >
                Vendor POS
              </Link>
              <Link
                href="/employee/pos"
                className="rounded-lg bg-pink-600/30 px-2.5 py-1 font-medium text-white hover:bg-pink-600/50"
              >
                Employee POS
              </Link>
              <Link
                href="/customer"
                className="rounded-lg bg-pink-600/30 px-2.5 py-1 font-medium text-white hover:bg-pink-600/50"
              >
                Customer Wallet
              </Link>
              <Link
                href="/admin"
                className="rounded-lg bg-pink-600/30 px-2.5 py-1 font-medium text-white hover:bg-pink-600/50"
              >
                Super Admin
              </Link>
            </div>
          </div>
          <Link
            href="/"
            className="flex h-9 w-full items-center justify-center rounded-lg bg-gradient-to-r from-[#8e11ba] to-[#e11d74] font-semibold text-white hover:brightness-110"
          >
            Reconnect &amp; Retry
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
