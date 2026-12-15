"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Dumbbell,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface GymPlan {
  id: string;
  name: string;
  duration_type: "monthly" | "quarterly" | "yearly" | "custom";
  duration_days: number;
  price: number;
  referral_bonus_days: number;
}

interface GymMembershipRow {
  id: string;
  member_name: string;
  member_phone_e164: string;
  plan_name: string;
  duration_type: string;
  start_date: string;
  end_date: string;
  amount_paid: number;
  payment_method: string;
  trainer_name: string | null;
  status: string;
  renewal_health: "active" | "expiring_soon" | "expired" | "cancelled";
  days_remaining: number;
}

interface AttendanceRow {
  id: string;
  member_name: string;
  member_phone_e164: string;
  checkin_date: string;
  checkin_at: string;
}

interface TrainerOption {
  id: string;
  full_name: string;
  role_title: string;
}

interface GymPayload {
  plans: GymPlan[];
  memberships: GymMembershipRow[];
  attendance: AttendanceRow[];
  trainers: TrainerOption[];
  analytics: {
    totalMemberships: number;
    activeMembers: number;
    expiringWithin7Days: number;
    expiredMembers: number;
    todayCheckins: number;
    totalMembershipRevenue: number;
  };
}

export function GymPanel({ isOwner }: { isOwner: boolean }) {
  const [data, setData] = useState<GymPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<"members" | "enroll" | "plans" | "attendance">(
    "members"
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  // Enroll form
  const [memberName, setMemberName] = useState("");
  const [memberPhone, setMemberPhone] = useState("");
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [planName, setPlanName] = useState("Monthly Membership");
  const [durationType, setDurationType] = useState<
    "monthly" | "quarterly" | "yearly" | "custom"
  >("monthly");
  const [durationDays, setDurationDays] = useState("30");
  const [amountPaid, setAmountPaid] = useState("1200");
  const [paymentMethod, setPaymentMethod] = useState("upi");
  const [trainerId, setTrainerId] = useState("");
  const [referredByPhone, setReferredByPhone] = useState("");

  // Create plan form
  const [newPlanName, setNewPlanName] = useState("");
  const [newPlanType, setNewPlanType] = useState<
    "monthly" | "quarterly" | "yearly" | "custom"
  >("monthly");
  const [newPlanDays, setNewPlanDays] = useState("30");
  const [newPlanPrice, setNewPlanPrice] = useState("1200");
  const [newPlanBonus, setNewPlanBonus] = useState("7");

  async function refresh() {
    try {
      const res = await fetch("/api/gym/memberships");
      const json = await res.json();
      if (!res.ok) {
        if (json.migrationMissing) setMigrationMissing(true);
        setError(json.error ?? "Failed to load gym dashboard.");
      } else {
        setMigrationMissing(false);
        setError(null);
        setData(json as GymPayload);
      }
    } catch {
      setError("Network error loading gym dashboard.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/gym/memberships");
        const json = await res.json();
        if (!active) return;
        if (!res.ok) {
          if (json.migrationMissing) setMigrationMissing(true);
          setError(json.error ?? "Failed to load gym dashboard.");
        } else {
          setMigrationMissing(false);
          setData(json as GymPayload);
        }
      } catch {
        if (active) setError("Network error loading gym dashboard.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  function applyPlanSelection(id: string) {
    setSelectedPlanId(id);
    const plan = data?.plans.find((p) => p.id === id);
    if (!plan) return;
    setPlanName(plan.name);
    setDurationType(plan.duration_type);
    setDurationDays(String(plan.duration_days));
    setAmountPaid(String(plan.price));
  }

  async function handleEnroll(e: React.FormEvent) {
    e.preventDefault();
    setBusyId("enroll");
    setError(null);
    setNotice(null);

    const trainer = data?.trainers.find((t) => t.id === trainerId);

    try {
      const res = await fetch("/api/gym/memberships", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "enroll",
          memberName,
          memberPhone,
          planId: selectedPlanId || null,
          planName,
          durationType,
          durationDays: Number(durationDays),
          amountPaid: Number(amountPaid),
          paymentMethod,
          trainerEmployeeId: trainer?.id ?? null,
          trainerName: trainer?.full_name ?? null,
          referredByPhone: referredByPhone.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to enroll member.");
      } else {
        setNotice(
          `Member enrolled!${json.referralExtended ? " Referrer membership extended with referral bonus days." : ""}`
        );
        setMemberName("");
        setMemberPhone("");
        setReferredByPhone("");
        await refresh();
        setTab("members");
      }
    } catch {
      setError("Network error enrolling member.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreatePlan(e: React.FormEvent) {
    e.preventDefault();
    setBusyId("plan");
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/gym/memberships", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "plan",
          name: newPlanName,
          durationType: newPlanType,
          durationDays: Number(newPlanDays),
          price: Number(newPlanPrice),
          referralBonusDays: Number(newPlanBonus),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to save membership plan.");
      } else {
        setNotice(`Plan "${newPlanName}" added.`);
        setNewPlanName("");
        await refresh();
      }
    } catch {
      setError("Network error saving plan.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCheckIn(membership: GymMembershipRow) {
    setBusyId(membership.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/gym/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ membershipId: membership.id }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to record check-in.");
      } else {
        setNotice(`Checked in ${membership.member_name} for today.`);
        await refresh();
      }
    } catch {
      setError("Network error recording check-in.");
    } finally {
      setBusyId(null);
    }
  }

  if (loading && !data) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-slate-500">
          Loading gym memberships & attendance...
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
            <p className="font-semibold">Phase 11 SQL Migration Required</p>
            <p className="mt-0.5 text-xs">
              Run <code>supabase/migrations/0011_phase11_gym_medical.sql</code>{" "}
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

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Active Members</span>
              <Dumbbell className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-1 text-2xl font-bold">
              {data?.analytics.activeMembers ?? 0}
            </p>
            <p className="text-[11px] text-slate-500">
              {data?.analytics.expiredMembers ?? 0} expired
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Renewals Due (7d)</span>
              <CalendarClock className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-1 text-2xl font-bold text-amber-600">
              {data?.analytics.expiringWithin7Days ?? 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Today&apos;s Check-Ins</span>
              <UserCheck className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-1 text-2xl font-bold text-emerald-600">
              {data?.analytics.todayCheckins ?? 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Membership Revenue</span>
              <UserPlus className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-1 text-2xl font-bold">
              ₹
              {(data?.analytics.totalMembershipRevenue ?? 0).toLocaleString(
                "en-IN"
              )}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={tab === "members" ? "primary" : "outline"}
          onClick={() => setTab("members")}
        >
          Memberships ({data?.memberships.length ?? 0})
        </Button>
        <Button
          size="sm"
          variant={tab === "enroll" ? "primary" : "outline"}
          onClick={() => setTab("enroll")}
        >
          Enroll / Renew Member
        </Button>
        <Button
          size="sm"
          variant={tab === "attendance" ? "primary" : "outline"}
          onClick={() => setTab("attendance")}
        >
          Attendance Log ({data?.attendance.length ?? 0})
        </Button>
        {isOwner && (
          <Button
            size="sm"
            variant={tab === "plans" ? "primary" : "outline"}
            onClick={() => setTab("plans")}
          >
            Membership Plans ({data?.plans.length ?? 0})
          </Button>
        )}
      </div>

      {tab === "members" && (
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Members & Daily Check-In</h2>
          </CardHeader>
          <CardContent className="space-y-2">
            {(data?.memberships.length ?? 0) === 0 ? (
              <p className="text-sm text-slate-500">
                No gym members enrolled yet. Click &quot;Enroll / Renew Member&quot;
                to add your first member.
              </p>
            ) : (
              data?.memberships.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">
                        {m.member_name}
                      </span>
                      <Badge
                        variant={
                          m.renewal_health === "active"
                            ? "success"
                            : m.renewal_health === "expiring_soon"
                              ? "warning"
                              : "danger"
                        }
                      >
                        {m.renewal_health === "expiring_soon"
                          ? `Expires in ${m.days_remaining}d`
                          : m.renewal_health}
                      </Badge>
                      <Badge variant="default">{m.plan_name}</Badge>
                    </div>
                    <p className="mt-1 text-slate-500">
                      {m.member_phone_e164} · Ends: {m.end_date} · Paid: ₹
                      {m.amount_paid.toLocaleString("en-IN")} (
                      {m.payment_method.toUpperCase()})
                      {m.trainer_name ? ` · Trainer: ${m.trainer_name}` : ""}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={
                      busyId === m.id ||
                      m.renewal_health === "expired" ||
                      m.renewal_health === "cancelled"
                    }
                    onClick={() => handleCheckIn(m)}
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    Check In Today
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {tab === "enroll" && (
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Enroll or Renew Gym Member</h2>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleEnroll} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Member Full Name *
                  </label>
                  <Input
                    required
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    placeholder="e.g., Karthik Reddy"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Mobile Number *
                  </label>
                  <Input
                    required
                    value={memberPhone}
                    onChange={(e) => setMemberPhone(e.target.value)}
                    placeholder="10-digit Indian mobile"
                  />
                </div>

                {(data?.plans.length ?? 0) > 0 && (
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-medium">
                      Quick Select Saved Plan
                    </label>
                    <select
                      value={selectedPlanId}
                      onChange={(e) => applyPlanSelection(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="">-- Custom / Manual Plan --</option>
                      {data?.plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.duration_days} days · ₹{p.price})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Plan Name *
                  </label>
                  <Input
                    required
                    value={planName}
                    onChange={(e) => setPlanName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Duration (Days) *
                  </label>
                  <Input
                    type="number"
                    min={1}
                    required
                    value={durationDays}
                    onChange={(e) => setDurationDays(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Fee Collected (₹) *
                  </label>
                  <Input
                    type="number"
                    min={0}
                    required
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Payment Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                    <option value="card">Card</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Assigned Trainer (Optional)
                  </label>
                  <select
                    value={trainerId}
                    onChange={(e) => setTrainerId(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="">-- No trainer assigned --</option>
                    {(data?.trainers ?? []).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.full_name} ({t.role_title})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Referred By Member Mobile (+7 Bonus Days)
                  </label>
                  <Input
                    value={referredByPhone}
                    onChange={(e) => setReferredByPhone(e.target.value)}
                    placeholder="Optional referrer 10-digit mobile"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  disabled={busyId === "enroll" || migrationMissing}
                >
                  {busyId === "enroll"
                    ? "Enrolling..."
                    : "Enroll & Record Payment"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {tab === "attendance" && (
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Recent Attendance Check-Ins</h2>
          </CardHeader>
          <CardContent className="space-y-2">
            {(data?.attendance.length ?? 0) === 0 ? (
              <p className="text-sm text-slate-500">
                No check-ins recorded yet.
              </p>
            ) : (
              data?.attendance.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                >
                  <span className="font-semibold">
                    {a.member_name} ({a.member_phone_e164})
                  </span>
                  <span className="text-slate-500">
                    {new Date(a.checkin_at).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {tab === "plans" && isOwner && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <h2 className="font-semibold">Create Membership Plan</h2>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreatePlan} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Plan Name *
                  </label>
                  <Input
                    required
                    value={newPlanName}
                    onChange={(e) => setNewPlanName(e.target.value)}
                    placeholder="e.g., Quarterly Transformation"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium">
                      Cycle
                    </label>
                    <select
                      value={newPlanType}
                      onChange={(e) =>
                        setNewPlanType(
                          e.target.value as
                            | "monthly"
                            | "quarterly"
                            | "yearly"
                            | "custom"
                        )
                      }
                      className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="monthly">Monthly (30d)</option>
                      <option value="quarterly">Quarterly (90d)</option>
                      <option value="yearly">Yearly (365d)</option>
                      <option value="custom">Custom</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">
                      Duration (Days)
                    </label>
                    <Input
                      type="number"
                      min={1}
                      value={newPlanDays}
                      onChange={(e) => setNewPlanDays(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">
                      Price (₹)
                    </label>
                    <Input
                      type="number"
                      min={0}
                      value={newPlanPrice}
                      onChange={(e) => setNewPlanPrice(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">
                      Referral Bonus (Days)
                    </label>
                    <Input
                      type="number"
                      min={0}
                      value={newPlanBonus}
                      onChange={(e) => setNewPlanBonus(e.target.value)}
                    />
                  </div>
                </div>
                <Button type="submit" disabled={busyId === "plan"}>
                  Save Membership Plan
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="font-semibold">Configured Plans</h2>
            </CardHeader>
            <CardContent className="space-y-2">
              {(data?.plans.length ?? 0) === 0 ? (
                <p className="text-sm text-slate-500">No plans created yet.</p>
              ) : (
                data?.plans.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                  >
                    <div>
                      <p className="text-sm font-semibold">{p.name}</p>
                      <p className="text-slate-500">
                        {p.duration_days} days · +{p.referral_bonus_days}d
                        referral bonus
                      </p>
                    </div>
                    <p className="text-sm font-bold">₹{p.price}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
