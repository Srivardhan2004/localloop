"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  QrCode,
  Receipt,
  ShieldCheck,
} from "lucide-react";
import { QrCodeImage } from "@/components/customer/qr-card-svg";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { computeMembershipCountdown } from "@/lib/billing/subscriptions";
import { buildUpiPaymentUri } from "@/lib/sales/upi";

interface PlanRow {
  code: "starter" | "growth" | "premium";
  name: string;
  tierLabel?: string;
  monthly_price_inr: number;
  max_branches: number;
  max_businesses?: number;
  max_staff?: number;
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

interface AdminUpiConfig {
  upiId: string;
  payeeName: string;
  qrImage: string;
}

export function VendorBillingPanel() {
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [pilotMode, setPilotMode] = useState(true);
  const [paidCheckoutEnabled, setPaidCheckoutEnabled] = useState(false);
  const [razorpayConfigured, setRazorpayConfigured] = useState(false);
  const [adminUpiConfig, setAdminUpiConfig] = useState<AdminUpiConfig>({
    upiId: "",
    payeeName: "LocalLoop Platform",
    qrImage: "",
  });
  const [selectedPlanCode, setSelectedPlanCode] = useState<
    PlanRow["code"] | null
  >("starter");
  const [utrReference, setUtrReference] = useState("");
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
        if (json.adminUpiConfig) setAdminUpiConfig(json.adminUpiConfig);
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
          if (json.adminUpiConfig) setAdminUpiConfig(json.adminUpiConfig);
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

  async function handleSubmitUpiPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPlanCode) return;
    setBusyId("submit_upi");
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_upi_payment",
          planCode: selectedPlanCode,
          billingCycle,
          utrReference,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to submit UPI payment reference.");
      } else {
        setUtrReference("");
        setNotice(
          json.message ??
            "Payment reference submitted! Your dashboard will be visible within 24 hours after paying the subscription and Super Admin approval."
        );
        await refresh();
      }
    } catch {
      setError("Network error submitting payment reference.");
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

  const countdown = computeMembershipCountdown({
    subscriptions,
    pilotMode,
  });
  const chosenPlan = plans.find((p) => p.code === selectedPlanCode) ?? plans[0];
  const chosenAmountInr = chosenPlan
    ? billingCycle === "yearly"
      ? chosenPlan.monthly_price_inr * 10
      : chosenPlan.monthly_price_inr
    : 0;
  const hasAdminQr = Boolean(
    adminUpiConfig.qrImage || adminUpiConfig.upiId.trim()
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

      {/* Membership Countdown & 24-Hr Activation Banner */}
      <Card
        className={
          countdown.state === "active"
            ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900 dark:bg-emerald-950/20"
            : countdown.state === "pending_verification"
              ? "border-amber-300 bg-amber-50/60 dark:border-amber-800 dark:bg-amber-950/20"
              : "border-indigo-200 bg-indigo-50/40 dark:border-indigo-900 dark:bg-indigo-950/20"
        }
      >
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
          <div className="flex items-start gap-2.5">
            {countdown.state === "pending_verification" ? (
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            ) : (
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            )}
            <div>
              <p className="text-sm font-semibold">
                {countdown.planName} — {countdown.label}
              </p>
              <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                {countdown.detail}
              </p>
            </div>
          </div>
          <Badge
            variant={
              countdown.state === "active" || countdown.state === "pilot"
                ? "success"
                : countdown.state === "pending_verification"
                  ? "warning"
                  : "danger"
            }
          >
            {countdown.state === "active"
              ? countdown.label
              : countdown.state === "pending_verification"
                ? "24-Hr Verification"
                : countdown.state === "pilot"
                  ? "Pilot Free (₹0)"
                  : "Expired"}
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
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-bold">{p.name}</span>
                  <Badge variant="info">
                    {p.tierLabel ?? `${p.max_branches} branch(es)`}
                  </Badge>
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
                <div className="space-y-2">
                  <Button
                    className="w-full"
                    variant={selectedPlanCode === p.code ? "primary" : "outline"}
                    disabled={migrationMissing}
                    onClick={() => setSelectedPlanCode(p.code)}
                  >
                    <QrCode className="h-4 w-4" />
                    {selectedPlanCode === p.code
                      ? "Selected for UPI Payment"
                      : `Pay ₹${price.toLocaleString("en-IN")} via Admin UPI QR`}
                  </Button>
                  {paidCheckoutEnabled && razorpayConfigured && (
                    <Button
                      className="w-full"
                      size="sm"
                      variant="outline"
                      disabled={busyId === p.code || migrationMissing}
                      onClick={() => handleStartCheckout(p.code)}
                    >
                      <CreditCard className="h-4 w-4" />
                      Subscribe with Razorpay
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Super Admin Subscription UPI QR Checkout */}
      {chosenPlan && (
        <Card className="border-indigo-200 dark:border-indigo-900">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <QrCode className="h-4 w-4 text-indigo-600" />
                <h2 className="font-semibold">
                  Pay Super Admin Subscription ({chosenPlan.name} · ₹
                  {chosenAmountInr.toLocaleString("en-IN")}/{billingCycle})
                </h2>
              </div>
              <Badge variant="info">Direct UPI QR + UTR Approval</Badge>
            </div>
          </CardHeader>
          <CardContent className="grid gap-6 md:grid-cols-2">
            <div className="flex flex-col items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 text-center dark:border-indigo-900 dark:bg-indigo-950/20">
              {hasAdminQr ? (
                <>
                  {adminUpiConfig.qrImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={adminUpiConfig.qrImage}
                      alt="Super Admin subscription QR"
                      className="h-48 w-48 rounded-lg border bg-white object-contain p-1.5"
                    />
                  ) : (
                    <QrCodeImage
                      value={buildUpiPaymentUri({
                        upiId: adminUpiConfig.upiId,
                        businessName: adminUpiConfig.payeeName || "LocalLoop Platform",
                        amount: chosenAmountInr,
                        note: `${chosenPlan.code}-${billingCycle}`,
                      })}
                      size={180}
                    />
                  )}
                  <p className="mt-2 text-sm font-bold">
                    Scan &amp; Pay ₹{chosenAmountInr.toLocaleString("en-IN")}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Payee: {adminUpiConfig.payeeName || "LocalLoop Platform"}
                    {adminUpiConfig.upiId ? ` · UPI: ${adminUpiConfig.upiId}` : ""}
                  </p>
                </>
              ) : (
                <p className="text-xs text-slate-500">
                  Super Admin has not uploaded their subscription UPI QR yet in{" "}
                  <code>/admin/subscriptions</code>.
                </p>
              )}
            </div>

            <form onSubmit={handleSubmitUpiPayment} className="space-y-3 text-xs">
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                <p className="font-semibold">24-Hour Activation Notice</p>
                <p className="mt-1">
                  After scanning the Super Admin QR and completing payment, enter
                  your UPI UTR / Transaction Reference below.{" "}
                  <strong>
                    Your dashboard will be visible within 24 hours after paying
                    the subscription and Super Admin approval.
                  </strong>
                </p>
              </div>
              <div>
                <label className="mb-1 block font-medium">
                  UPI UTR / Transaction Reference Number
                </label>
                <Input
                  value={utrReference}
                  onChange={(e) => setUtrReference(e.target.value)}
                  placeholder="e.g. 435198204112 (12-digit UTR)"
                  minLength={6}
                  required
                />
              </div>
              <Button
                type="submit"
                className="w-full"
                disabled={busyId === "submit_upi" || migrationMissing}
              >
                {busyId === "submit_upi"
                  ? "Submitting Payment Reference..."
                  : `Submit ₹${chosenAmountInr.toLocaleString("en-IN")} Payment Reference`}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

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
