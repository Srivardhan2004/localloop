"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  IndianRupee,
  Settings2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface AdminPlanRow {
  code: "starter" | "growth" | "premium";
  name: string;
  monthly_price_inr: number;
  max_branches: number;
  daily_message_limit: number;
  is_active: boolean;
}

interface AdminSubRow {
  id: string;
  business_id: string;
  plan_code: string;
  plan_name: string;
  amount_inr: number;
  status: string;
  billing_cycle: string;
  ends_at: string | null;
  businesses: { name: string } | Array<{ name: string }> | null;
}

interface AdminBizOption {
  id: string;
  name: string;
  city: string | null;
  pilot_mode: boolean;
}

interface AdminSubsPayload {
  plans: AdminPlanRow[];
  subscriptions: AdminSubRow[];
  businesses: AdminBizOption[];
  metrics: {
    activePaidSubscriptions: number;
    pilotSubscriptions: number;
    monthlyRecurringRevenueInr: number;
    collectedRevenueInr: number;
    failedPaymentsCount: number;
  };
  razorpayConfigured: boolean;
  paidCheckoutEnabled: boolean;
}

export function AdminSubscriptionsPanel() {
  const [data, setData] = useState<AdminSubsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Plan edit state
  const [planDrafts, setPlanDrafts] = useState<Record<string, AdminPlanRow>>({});

  // Manual assign state
  const [assignBizId, setAssignBizId] = useState("");
  const [assignPlanCode, setAssignPlanCode] = useState("pilot");
  const [assignStatus, setAssignStatus] = useState("pilot");
  const [assignDays, setAssignDays] = useState("30");

  async function refresh() {
    try {
      const res = await fetch("/api/subscriptions");
      const json = await res.json();
      if (!res.ok) {
        if (json.migrationMissing) setMigrationMissing(true);
        setError(json.error ?? "Failed to load subscriptions console.");
      } else {
        setMigrationMissing(false);
        setError(null);
        setData(json as AdminSubsPayload);
        const drafts: Record<string, AdminPlanRow> = {};
        for (const p of json.plans ?? []) {
          drafts[p.code] = p;
        }
        setPlanDrafts(drafts);
      }
    } catch {
      setError("Network error loading subscriptions.");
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
          if (json.migrationMissing) setMigrationMissing(true);
          setError(json.error ?? "Failed to load subscriptions console.");
        } else {
          setMigrationMissing(false);
          setData(json as AdminSubsPayload);
          const drafts: Record<string, AdminPlanRow> = {};
          for (const p of json.plans ?? []) {
            drafts[p.code] = p;
          }
          setPlanDrafts(drafts);
        }
      } catch {
        if (active) setError("Network error loading subscriptions.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function savePlan(code: AdminPlanRow["code"]) {
    const draft = planDrafts[code];
    if (!draft) return;
    setBusyId(code);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_plan",
          planCode: code,
          name: draft.name,
          monthlyPriceInr: Number(draft.monthly_price_inr),
          maxBranches: Number(draft.max_branches),
          dailyMessageLimit: Number(draft.daily_message_limit),
          isActive: draft.is_active,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to update plan.");
      } else {
        setNotice(`Updated ${draft.name} plan pricing and limits.`);
        await refresh();
      }
    } catch {
      setError("Network error saving plan.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleAssign(e: React.FormEvent) {
    e.preventDefault();
    if (!assignBizId) return;
    setBusyId("assign");
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "admin_assign",
          businessId: assignBizId,
          planCode: assignPlanCode,
          status: assignStatus,
          durationDays: Number(assignDays),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to assign subscription.");
      } else {
        setNotice("Subscription assigned to business.");
        await refresh();
      }
    } catch {
      setError("Network error assigning subscription.");
    } finally {
      setBusyId(null);
    }
  }

  if (loading && !data) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-slate-500">
          Loading platform subscriptions & plans...
        </CardContent>
      </Card>
    );
  }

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

      {/* Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Platform MRR</span>
              <IndianRupee className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-1 text-2xl font-bold text-indigo-600">
              ₹
              {(data?.metrics.monthlyRecurringRevenueInr ?? 0).toLocaleString(
                "en-IN"
              )}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Paid / Pilot Subscriptions</p>
            <p className="mt-1 text-2xl font-bold">
              {data?.metrics.activePaidSubscriptions ?? 0}{" "}
              <span className="text-sm font-normal text-slate-500">
                / {data?.metrics.pilotSubscriptions ?? 0} pilot
              </span>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Collected Subscription Fees</p>
            <p className="mt-1 text-2xl font-bold text-emerald-600">
              ₹
              {(data?.metrics.collectedRevenueInr ?? 0).toLocaleString("en-IN")}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Razorpay Gateway</span>
              <CreditCard className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-1 text-sm font-semibold">
              {data?.razorpayConfigured ? "Keys Configured" : "Not Configured"} ·{" "}
              {data?.paidCheckoutEnabled ? "Checkout Live" : "Pilot Only"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Plan Configuration */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Settings2 className="h-4 w-4 text-indigo-600" />
            <h2 className="font-semibold">Modify Subscription Plan Prices & Quotas</h2>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          {Object.values(planDrafts).map((p) => (
            <div
              key={p.code}
              className="space-y-3 rounded-xl border border-slate-200 p-4 text-xs dark:border-slate-800"
            >
              <Badge variant="info">{p.code.toUpperCase()}</Badge>
              <div>
                <label className="mb-1 block font-medium">Plan Name</label>
                <Input
                  value={p.name}
                  onChange={(e) =>
                    setPlanDrafts((prev) => ({
                      ...prev,
                      [p.code]: { ...p, name: e.target.value },
                    }))
                  }
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">
                  Monthly Price (₹)
                </label>
                <Input
                  type="number"
                  min={0}
                  value={p.monthly_price_inr}
                  onChange={(e) =>
                    setPlanDrafts((prev) => ({
                      ...prev,
                      [p.code]: {
                        ...p,
                        monthly_price_inr: Number(e.target.value) || 0,
                      },
                    }))
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block font-medium">Max Branches</label>
                  <Input
                    type="number"
                    min={1}
                    value={p.max_branches}
                    onChange={(e) =>
                      setPlanDrafts((prev) => ({
                        ...prev,
                        [p.code]: {
                          ...p,
                          max_branches: Number(e.target.value) || 1,
                        },
                      }))
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium">Msgs / Day</label>
                  <Input
                    type="number"
                    min={10}
                    value={p.daily_message_limit}
                    onChange={(e) =>
                      setPlanDrafts((prev) => ({
                        ...prev,
                        [p.code]: {
                          ...p,
                          daily_message_limit: Number(e.target.value) || 500,
                        },
                      }))
                    }
                  />
                </div>
              </div>
              <Button
                size="sm"
                className="w-full"
                disabled={busyId === p.code}
                onClick={() => savePlan(p.code)}
              >
                Save {p.name}
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Assign Subscription */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Assign or Extend Business Subscription</h2>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleAssign}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
          >
            <select
              required
              value={assignBizId}
              onChange={(e) => setAssignBizId(e.target.value)}
              className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900 lg:col-span-2"
            >
              <option value="">-- Select Business --</option>
              {(data?.businesses ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.city ?? "Local"})
                </option>
              ))}
            </select>
            <select
              value={assignPlanCode}
              onChange={(e) => setAssignPlanCode(e.target.value)}
              className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="pilot">Free Pilot</option>
              <option value="starter">Starter</option>
              <option value="growth">Growth</option>
              <option value="premium">Premium</option>
            </select>
            <select
              value={assignStatus}
              onChange={(e) => setAssignStatus(e.target.value)}
              className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="pilot">Pilot</option>
              <option value="active">Active (Paid)</option>
              <option value="past_due">Past Due</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <div className="flex gap-2">
              <Input
                type="number"
                min={1}
                value={assignDays}
                onChange={(e) => setAssignDays(e.target.value)}
              />
              <Button type="submit" disabled={busyId === "assign"}>
                Assign
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Subscriptions Ledger */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Business Subscriptions Ledger</h2>
        </CardHeader>
        <CardContent className="space-y-2">
          {(data?.subscriptions.length ?? 0) === 0 ? (
            <p className="text-sm text-slate-500">
              No explicit subscription records assigned yet (all businesses run
              on free Pilot access).
            </p>
          ) : (
            data?.subscriptions.map((s) => {
              const biz = Array.isArray(s.businesses)
                ? s.businesses[0]
                : s.businesses;
              return (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div>
                    <span className="font-semibold">
                      {biz?.name ?? "Business"}
                    </span>{" "}
                    · {s.plan_name} (₹{s.amount_inr}/{s.billing_cycle})
                  </div>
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
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
