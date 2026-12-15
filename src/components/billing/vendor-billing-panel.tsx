"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Receipt,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

interface PlanRow {
  code: "starter" | "growth" | "premium";
  name: string;
  monthly_price_inr: number;
  max_branches: number;
  daily_message_limit: number;
  features: string[];
  is_active: boolean;
}

interface SubscriptionRow {
  id: string;
  plan_code: string;
  plan_name: string;
  amount_inr: number;
  status: string;
  billing_cycle: string;
  starts_at: string;
  ends_at: string | null;
}

interface InvoiceRow {
  id: string;
  invoice_number: string;
  amount_inr: number;
  status: string;
  payment_method: string | null;
  issued_at: string;
}

export function VendorBillingPanel() {
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [pilotMode, setPilotMode] = useState(true);
  const [paidCheckoutEnabled, setPaidCheckoutEnabled] = useState(false);
  const [razorpayConfigured, setRazorpayConfigured] = useState(false);
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">(
    "monthly"
  );
  const [loading, setLoading] = useState(true);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function refresh() {
    try {
      const res = await fetch("/api/subscriptions");
      const json = await res.json();
      if (!res.ok) {
        if (json.migrationMissing) {
          setMigrationMissing(true);
          if (json.plans) setPlans(json.plans);
        }
        setError(json.error ?? "Failed to load subscription billing.");
      } else {
        setMigrationMissing(false);
        setError(null);
        setPlans(json.plans ?? []);
        setSubscriptions(json.subscriptions ?? []);
        setInvoices(json.invoices ?? []);
        setPilotMode(json.currentBusiness?.pilot_mode ?? true);
        setPaidCheckoutEnabled(Boolean(json.paidCheckoutEnabled));
        setRazorpayConfigured(Boolean(json.razorpayConfigured));
      }
    } catch {
      setError("Network error loading subscription billing.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/subscriptions");
        const json = await res.json();
        if (!active) return;
        if (!res.ok) {
          if (json.migrationMissing) {
            setMigrationMissing(true);
            if (json.plans) setPlans(json.plans);
          }
          setError(json.error ?? "Failed to load subscription billing.");
        } else {
          setMigrationMissing(false);
          setPlans(json.plans ?? []);
          setSubscriptions(json.subscriptions ?? []);
          setInvoices(json.invoices ?? []);
          setPilotMode(json.currentBusiness?.pilot_mode ?? true);
          setPaidCheckoutEnabled(Boolean(json.paidCheckoutEnabled));
          setRazorpayConfigured(Boolean(json.razorpayConfigured));
        }
      } catch {
        if (active) setError("Network error loading subscription billing.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function handleStartCheckout(planCode: PlanRow["code"]) {
    setBusyId(planCode);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_order",
          planCode,
          billingCycle,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Unable to initiate Razorpay checkout.");
      } else {
        setNotice(
          `Razorpay order ${json.order?.id ?? ""} created. Complete payment via Razorpay Checkout to activate your plan.`
        );
        await refresh();
      }
    } catch {
      setError("Network error creating order.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancel(subscriptionId: string) {
    setBusyId(subscriptionId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "cancel_subscription",
          subscriptionId,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to cancel subscription.");
      } else {
        setNotice("Subscription marked cancelled.");
        await refresh();
      }
    } catch {
      setError("Network error cancelling subscription.");
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-slate-500">
          Loading subscription plans & invoices...
        </CardContent>
      </Card>
    );
  }

  const activeSub = subscriptions.find(
    (s) => s.status === "active" || s.status === "pilot"
  );

  return (
    <div className="space-y-6">
      {migrationMissing && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Phase 13 SQL Migration Required</p>
            <p className="mt-0.5 text-xs">
              Run{" "}
              <code>
                supabase/migrations/0013_phase13_subscriptions_razorpay.sql
              </code>{" "}
              in Supabase SQL Editor, then refresh.
            </p>
          </div>
        </div>
      )}

      <Card className="border-emerald-200 bg-emerald-50/40 dark:border-emerald-900 dark:bg-emerald-950/20">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="text-sm font-semibold">
                {pilotMode
                  ? "Free LocalLoop Pilot Account Active"
                  : `Current Plan: ${activeSub?.plan_name ?? "Active"}`}
              </p>
              <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                {paidCheckoutEnabled && razorpayConfigured
                  ? "Razorpay checkout is enabled for upgrades and renewals."
                  : "No charges are active during the pilot phase. Plans below show upcoming pricing once paid billing is enabled."}
              </p>
            </div>
          </div>
          <Badge variant={pilotMode ? "success" : "info"}>
            {pilotMode ? "Pilot Free (₹0)" : activeSub?.status ?? "Active"}
          </Badge>
        </CardContent>
      </Card>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Cycle Toggle + Plans Grid */}
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">LocalLoop Subscription Plans</h2>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={billingCycle === "monthly" ? "primary" : "outline"}
            onClick={() => setBillingCycle("monthly")}
          >
            Monthly
          </Button>
          <Button
            size="sm"
            variant={billingCycle === "yearly" ? "primary" : "outline"}
            onClick={() => setBillingCycle("yearly")}
          >
            Yearly (2 Months Free)
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {plans.map((p) => {
          const price =
            billingCycle === "yearly"
              ? p.monthly_price_inr * 10
              : p.monthly_price_inr;
          return (
            <Card key={p.code}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <span className="text-base font-bold">{p.name}</span>
                  <Badge variant="info">{p.max_branches} branch(es)</Badge>
                </div>
                <p className="mt-1 text-2xl font-bold">
                  ₹{price.toLocaleString("en-IN")}
                  <span className="text-xs font-normal text-slate-500">
                    /{billingCycle === "yearly" ? "year" : "month"}
                  </span>
                </p>
                <p className="text-[11px] text-slate-500">
                  Up to {p.daily_message_limit} campaign messages/day
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {(Array.isArray(p.features) ? p.features : []).map((f) => (
                    <li key={f}>✓ {f}</li>
                  ))}
                </ul>
                <Button
                  className="w-full"
                  variant={
                    paidCheckoutEnabled && razorpayConfigured
                      ? "primary"
                      : "outline"
                  }
                  disabled={
                    busyId === p.code ||
                    !paidCheckoutEnabled ||
                    !razorpayConfigured ||
                    migrationMissing
                  }
                  onClick={() => handleStartCheckout(p.code)}
                >
                  <CreditCard className="h-4 w-4" />
                  {paidCheckoutEnabled && razorpayConfigured
                    ? `Subscribe with Razorpay`
                    : "Included Free in Pilot"}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Subscription & Invoice History */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Subscription History</h2>
          </CardHeader>
          <CardContent className="space-y-2">
            {subscriptions.length === 0 ? (
              <p className="text-sm text-slate-500">
                Running on default free Pilot access.
              </p>
            ) : (
              subscriptions.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{s.plan_name}</span>
                      <Badge
                        variant={
                          s.status === "active" || s.status === "pilot"
                            ? "success"
                            : "warning"
                        }
                      >
                        {s.status}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-slate-500">
                      ₹{s.amount_inr} / {s.billing_cycle} · Starts:{" "}
                      {new Date(s.starts_at).toLocaleDateString()}
                    </p>
                  </div>
                  {s.status === "active" && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === s.id}
                      onClick={() => handleCancel(s.id)}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-indigo-600" />
              <h2 className="font-semibold">Subscription Invoices</h2>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {invoices.length === 0 ? (
              <p className="text-sm text-slate-500">
                No subscription invoices issued yet.
              </p>
            ) : (
              invoices.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div>
                    <p className="font-semibold">{inv.invoice_number}</p>
                    <p className="text-slate-500">
                      {new Date(inv.issued_at).toLocaleDateString()} ·{" "}
                      {inv.payment_method ?? "razorpay"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold">₹{inv.amount_inr}</p>
                    <Badge
                      variant={inv.status === "paid" ? "success" : "warning"}
                    >
                      {inv.status}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
