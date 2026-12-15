"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Gift,
  QrCode,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface ScanResultPayload {
  verifiedSignature: boolean;
  card: {
    id: string;
    card_code: string;
    current_visits: number;
    lifetime_visits: number;
    points_balance: number;
    lifetime_points: number;
    customer_business_links:
      | { full_name: string; phone_e164: string }
      | Array<{ full_name: string; phone_e164: string }>
      | null;
  };
  rewards: Array<{
    id: string;
    title: string;
    reward_type: string;
    reward_value: number;
    status: string;
    expires_at: string | null;
  }>;
  program: {
    name: string;
    program_type: string;
    visits_required: number;
    points_to_redeem: number;
    spend_milestone_amount: number;
    reward_title: string;
  } | null;
}

export function QrScannerPanel() {
  const router = useRouter();
  const [qrInput, setQrInput] = useState("");
  const [scanResult, setScanResult] = useState<ScanResultPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function runScanAction(
    action: "lookup" | "credit_visit" | "redeem_reward",
    rewardId?: string
  ) {
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      const res = await fetch("/api/loyalty/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ qrInput, action, rewardId }),
      });
      const data = (await res.json()) as ScanResultPayload & { error?: string };
      if (!res.ok) {
        setError(data.error ?? "QR verification failed.");
        return;
      }

      setScanResult(data);
      if (action === "credit_visit") {
        setMessage("Verified visit credited to customer's loyalty card.");
      } else if (action === "redeem_reward") {
        setMessage("Reward redeemed successfully!");
      }
      router.refresh();
    } catch {
      setError("Network error verifying QR.");
    } finally {
      setBusy(false);
    }
  }

  const cust = scanResult?.card.customer_business_links
    ? Array.isArray(scanResult.card.customer_business_links)
      ? scanResult.card.customer_business_links[0]
      : scanResult.card.customer_business_links
    : null;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-indigo-600" />
            <h2 className="font-semibold">
              Scan Customer Loyalty QR / Card Code
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Paste or scan a signed QR token (<code>LLQR1...</code>) or card
            code (<code>LC-...</code>) to verify & credit rewards
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Input
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder="LLQR1.LC-XXXX... or LC-XXXXXXXX"
              className="flex-1 min-w-[240px]"
            />
            <Button
              type="button"
              variant="outline"
              disabled={busy || !qrInput.trim()}
              onClick={() => runScanAction("lookup")}
            >
              Verify Card
            </Button>
            <Button
              type="button"
              disabled={busy || !qrInput.trim()}
              onClick={() => runScanAction("credit_visit")}
            >
              Verify & Credit Visit
            </Button>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {message && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{message}</span>
            </div>
          )}

          {scanResult && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">
                      {cust?.full_name ?? "Customer"}
                    </span>
                    <Badge variant="default">
                      {scanResult.card.card_code}
                    </Badge>
                    {scanResult.verifiedSignature ? (
                      <Badge variant="success">
                        <ShieldCheck className="h-3 w-3" />
                        Signed QR Verified
                      </Badge>
                    ) : (
                      <Badge variant="info">Card Code Lookup</Badge>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    {cust?.phone_e164} · Lifetime visits:{" "}
                    {scanResult.card.lifetime_visits}
                  </p>
                </div>

                {scanResult.program && (
                  <div className="text-right text-xs">
                    <p className="font-semibold">{scanResult.program.name}</p>
                    <p className="text-indigo-600 dark:text-indigo-400">
                      {scanResult.program.program_type === "visit_based"
                        ? `${scanResult.card.current_visits} / ${scanResult.program.visits_required} visits`
                        : scanResult.program.program_type === "points_based"
                          ? `${scanResult.card.points_balance} / ${scanResult.program.points_to_redeem} pts`
                          : `₹${scanResult.card.points_balance} / ₹${scanResult.program.spend_milestone_amount}`}
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                  <Gift className="h-3.5 w-3.5 text-indigo-600" />
                  Available Rewards ({scanResult.rewards.length})
                </p>

                {scanResult.rewards.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No unlocked rewards ready to redeem yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {scanResult.rewards.map((rw) => (
                      <div
                        key={rw.id}
                        className="flex items-center justify-between rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs dark:border-emerald-900 dark:bg-slate-900"
                      >
                        <div className="flex items-center gap-2">
                          <Award className="h-4 w-4 text-emerald-600" />
                          <span className="font-semibold">{rw.title}</span>
                        </div>
                        <Button
                          size="sm"
                          disabled={busy}
                          onClick={() => runScanAction("redeem_reward", rw.id)}
                        >
                          Redeem Now
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
