import Link from "next/link";
import { AlertTriangle, RotateCcw, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export const instant = false;

export default async function PosPaymentFailedPage({
  searchParams,
}: {
  searchParams: Promise<{
    returnTo?: string;
    amount?: string;
    business?: string;
    reason?: string;
  }>;
}) {
  const params = await searchParams;
  const rawReturnTo = params.returnTo ?? "/vendor/pos";
  const safeReturnTo =
    rawReturnTo === "/vendor/pos" || rawReturnTo === "/employee/pos"
      ? rawReturnTo
      : "/vendor/pos";
  const amountNum = Number(params.amount ?? 0);
  const amountLabel = Number.isFinite(amountNum) && amountNum > 0
    ? `₹${amountNum.toLocaleString("en-IN")}`
    : null;
  const businessName = params.business || "Business POS";
  const reason =
    params.reason ||
    "UPI payment could not be confirmed, timed out, or the transaction was declined by the customer's bank app.";

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 dark:bg-slate-950">
      <Card className="w-full max-w-lg border-rose-300 shadow-lg dark:border-rose-900">
        <CardHeader className="space-y-2 border-b border-rose-100 bg-rose-50/70 pb-5 dark:border-rose-950 dark:bg-rose-950/30">
          <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300">
            <AlertTriangle className="h-5 w-5" />
            <span className="text-xs font-bold uppercase tracking-wider">
              404 · Payment Failed / Not Confirmed
            </span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Payment Failed{amountLabel ? ` (${amountLabel})` : ""}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {businessName} — Bill was NOT completed and stock was NOT deducted.
          </p>
        </CardHeader>
        <CardContent className="space-y-4 pt-5 text-sm">
          <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3.5 text-rose-800 dark:border-rose-900 dark:bg-rose-950/20 dark:text-rose-200">
            <p className="font-semibold">Reason</p>
            <p className="mt-1 text-xs">{reason}</p>
          </div>
          <ul className="list-disc space-y-1 pl-5 text-xs text-slate-600 dark:text-slate-400">
            <li>
              Ask the customer to retry scanning the business QR code or switch
              to Cash / Card payment.
            </li>
            <li>
              Only click &ldquo;Confirm UPI Paid &amp; Complete Bill&rdquo; once
              the amount appears in the business owner&apos;s UPI app or soundbox.
            </li>
          </ul>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link href={safeReturnTo} className="flex-1">
              <Button className="w-full">
                <RotateCcw className="h-4 w-4" />
                Try Again — Return to POS Billing
              </Button>
            </Link>
            <Link href="/dashboard">
              <Button variant="outline">
                <ArrowLeft className="h-4 w-4" />
                Dashboard
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
