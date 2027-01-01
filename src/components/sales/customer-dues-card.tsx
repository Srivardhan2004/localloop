"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  IndianRupee,
  RefreshCw,
  Search,
  Send,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type {
  ComputedDueBill,
  CustomerDueAccount,
  DueClaimRecord,
} from "@/lib/sales/dues";

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

export function CustomerDuesCard({
  refreshTrigger = 0,
  onSettled,
}: {
  refreshTrigger?: number;
  onSettled?: () => void;
}) {
  const [customers, setCustomers] = useState<CustomerDueAccount[]>([]);
  const [claims, setClaims] = useState<DueClaimRecord[]>([]);
  const [totalPendingDue, setTotalPendingDue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Settle modal / inline state per bill
  const [activeBill, setActiveBill] = useState<ComputedDueBill | null>(null);
  const [settleAmount, setSettleAmount] = useState("");
  const [settleMethod, setSettleMethod] = useState<
    "cash" | "upi" | "card" | "bank_transfer"
  >("cash");
  const [settleRef, setSettleRef] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadDues = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/sales/dues", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as {
        customers?: CustomerDueAccount[];
        totalPendingDue?: number;
        claims?: DueClaimRecord[];
      };
      setCustomers(json.customers ?? []);
      setTotalPendingDue(Number(json.totalPendingDue ?? 0));
      setClaims(json.claims ?? []);
    } catch {
      // Quiet offline failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/sales/dues", { cache: "no-store" });
        if (!res.ok || !active) return;
        const json = (await res.json()) as {
          customers?: CustomerDueAccount[];
          totalPendingDue?: number;
          claims?: DueClaimRecord[];
        };
        if (!active) return;
        setCustomers(json.customers ?? []);
        setTotalPendingDue(Number(json.totalPendingDue ?? 0));
        setClaims(json.claims ?? []);
      } catch {
        // Quiet offline failure
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshTrigger]);

  function openSettle(bill: ComputedDueBill) {
    setActiveBill(bill);
    setSettleAmount(String(bill.dueAmount));
    setSettleMethod("cash");
    setSettleRef("");
    setError(null);
    setNotice(null);
  }

  async function submitSettlement(
    saleId: string,
    billNumber: string,
    amount: number,
    method: "cash" | "upi" | "card" | "bank_transfer",
    referenceNo: string,
    claimId?: string
  ) {
    setBusyId(saleId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/sales/dues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          saleId,
          amount,
          paymentMethod: method,
          referenceNo,
          claimId,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        paidNow?: number;
        remainingDue?: number;
      };
      if (!res.ok) {
        setError(json.error ?? "Failed to record payment.");
        return;
      }
      setNotice(
        json.remainingDue === 0
          ? `Bill ${billNumber} fully settled (${formatInr(json.paidNow ?? amount)} received)!`
          : `Recorded ${formatInr(json.paidNow ?? amount)} on ${billNumber}. Remaining due: ${formatInr(json.remainingDue ?? 0)}.`
      );
      setActiveBill(null);
      await loadDues();
      onSettled?.();
    } catch {
      setError("Network error recording due payment.");
    } finally {
      setBusyId(null);
    }
  }

  async function sendDueReminder(bill: ComputedDueBill) {
    if (!bill.customerPhone) {
      setError("Customer mobile number is missing on this bill.");
      return;
    }
    setBusyId(`remind-${bill.saleId}`);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/sales/${bill.saleId}/receipt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channels: ["sms", "whatsapp"],
          phone: bill.customerPhone,
          customMessage: `Friendly reminder: Your pending balance for Bill ${bill.billNumber} is ₹${bill.dueAmount}. Tap the receipt link to view bill details or pay via UPI.`,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        receiptDelivery?: { statusNote?: string };
      };
      if (!res.ok) {
        setError(json.error ?? "Could not send reminder.");
        return;
      }
      setNotice(
        `Reminder sent to ${bill.customerName} (${json.receiptDelivery?.statusNote ?? "Dispatched"}).`
      );
    } catch {
      setError("Network error sending reminder.");
    } finally {
      setBusyId(null);
    }
  }

  const q = search.trim().toLowerCase();
  const filteredCustomers = customers.filter((c) => {
    if (!q) return true;
    return (
      c.customerName.toLowerCase().includes(q) ||
      (c.customerPhone ?? "").toLowerCase().includes(q) ||
      c.bills.some((b) => b.billNumber.toLowerCase().includes(q))
    );
  });

  return (
    <Card className="border-orange-200 dark:border-yellow-400/35">
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-500 text-white dark:bg-yellow-400 dark:text-slate-950">
            <Wallet className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Customer Due Amount List (Pay Later / Udhaar)
              </h2>
              <Badge variant={totalPendingDue > 0 ? "warning" : "success"}>
                Total Due: {formatInr(totalPendingDue)}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-[#c7b8e8]">
              Regular customers who will pay later — track balances, send
              payment links, or mark Cash/UPI payments received.
            </p>
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void loadDues()}
          disabled={loading}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Dues
        </Button>
      </CardHeader>

      <CardContent className="space-y-4 text-xs">
        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-700">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {/* Customer UPI Claims Waiting Confirmation */}
        {claims.length > 0 && (
          <div className="space-y-2 rounded-xl border border-blue-200 bg-blue-50/70 p-3 dark:border-yellow-400/35 dark:bg-purple-950/30">
            <p className="font-bold text-blue-800 dark:text-yellow-300">
              Customer UPI Payment Claims Pending Verification ({claims.length})
            </p>
            {claims.map((cl) => (
              <div
                key={cl.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-white px-3 py-2 dark:border-purple-500/30 dark:bg-[#0f0a1b]"
              >
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {cl.customerName} ({cl.customerPhone || "No phone"}) · Bill{" "}
                    {cl.billNumber}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Paid {formatInr(cl.amount)} via UPI · UTR:{" "}
                    <code>{cl.utrReference}</code>
                    {cl.note ? ` · ${cl.note}` : ""}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  disabled={busyId === cl.saleId}
                  onClick={() =>
                    void submitSettlement(
                      cl.saleId,
                      cl.billNumber,
                      cl.amount,
                      "upi",
                      cl.utrReference,
                      cl.id
                    )
                  }
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Confirm {formatInr(cl.amount)} Received
                </Button>
              </div>
            ))}
          </div>
        )}

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search due customer by name, mobile, or bill number..."
            className="h-9 pl-8 text-xs"
          />
        </div>

        {/* Collect Payment Modal Card */}
        {activeBill && (
          <div className="space-y-3 rounded-xl border-2 border-blue-500 bg-blue-50/40 p-3.5 dark:border-yellow-400 dark:bg-purple-950/30">
            <div className="flex items-center justify-between">
              <p className="font-bold text-slate-900 dark:text-white">
                Record Due Payment · {activeBill.customerName} (Bill{" "}
                {activeBill.billNumber})
              </p>
              <button
                type="button"
                onClick={() => setActiveBill(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-4">
              <Input
                type="number"
                min="1"
                max={activeBill.dueAmount}
                step="0.01"
                placeholder="Amount ₹"
                value={settleAmount}
                onChange={(e) => setSettleAmount(e.target.value)}
                className="h-9 text-xs"
              />
              <select
                value={settleMethod}
                onChange={(e) =>
                  setSettleMethod(e.target.value as typeof settleMethod)
                }
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>
              <Input
                placeholder="UTR / Reference (optional)"
                value={settleRef}
                onChange={(e) => setSettleRef(e.target.value)}
                className="h-9 text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="primary"
                disabled={
                  busyId === activeBill.saleId || Number(settleAmount) <= 0
                }
                onClick={() =>
                  void submitSettlement(
                    activeBill.saleId,
                    activeBill.billNumber,
                    Number(settleAmount) || activeBill.dueAmount,
                    settleMethod,
                    settleRef
                  )
                }
              >
                <IndianRupee className="h-3.5 w-3.5" />
                {busyId === activeBill.saleId ? "Saving..." : "Confirm Paid"}
              </Button>
            </div>
          </div>
        )}

        {loading && customers.length === 0 ? (
          <p className="py-4 text-center text-slate-500">
            Loading customer due balances...
          </p>
        ) : filteredCustomers.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 py-5 text-center text-slate-500 dark:border-purple-500/25">
            No pending customer due amounts right now. Select &ldquo;Pay Later /
            Due&rdquo; at POS checkout for regular customers who will pay later.
          </p>
        ) : (
          <div className="space-y-3">
            {filteredCustomers.map((cust) => (
              <div
                key={cust.customerKey}
                className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-purple-500/30 dark:bg-[#0b0714]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-purple-500/20">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {cust.customerName}
                      </span>
                      {cust.customerPhone && (
                        <Badge variant="default">{cust.customerPhone}</Badge>
                      )}
                      <Badge variant="warning">
                        {cust.billsCount} pending bill(s)
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Total Billed: {formatInr(cust.totalBilled)} · Paid So Far:{" "}
                      {formatInr(cust.totalPaid)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-base font-extrabold text-orange-600 dark:text-yellow-400">
                      Due: {formatInr(cust.totalDue)}
                    </p>
                  </div>
                </div>

                <div className="mt-2.5 space-y-2">
                  {cust.bills.map((bill) => (
                    <div
                      key={bill.saleId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-purple-500/20 dark:bg-[#120d21]"
                    >
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">
                          Bill #{bill.billNumber}{" "}
                          <span className="font-normal text-slate-500">
                            · {new Date(bill.soldAt).toLocaleDateString("en-IN")}
                          </span>
                        </p>
                        {bill.itemsSummary && (
                          <p className="text-[11px] text-slate-500">
                            {bill.itemsSummary}
                          </p>
                        )}
                        <p className="text-[11px] text-orange-700 dark:text-yellow-300">
                          Total: {formatInr(bill.totalAmount)} · Paid:{" "}
                          {formatInr(bill.paidAmount)} ·{" "}
                          <strong>Balance Due: {formatInr(bill.dueAmount)}</strong>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          href={`/receipt/${bill.saleId}`}
                          target="_blank"
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:border-blue-400 dark:border-purple-500/30 dark:bg-[#090611] dark:text-slate-200"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Bill
                        </Link>
                        {bill.customerPhone && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busyId === `remind-${bill.saleId}`}
                            onClick={() => void sendDueReminder(bill)}
                          >
                            <Send className="h-3 w-3" />
                            Remind
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          onClick={() => openSettle(bill)}
                        >
                          <Clock className="h-3 w-3" />
                          Collect Payment
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
