"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Award, CheckCircle2, Plus, Ticket } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { QrScannerPanel } from "@/components/loyalty/qr-scanner-panel";

export interface LoyaltyProgramView {
  id: string;
  name: string;
  program_type: "visit_based" | "points_based" | "spend_milestone";
  visits_required: number;
  points_per_100: number;
  points_to_redeem: number;
  spend_milestone_amount: number;
  min_spend_per_visit: number;
  reward_type: "free_service" | "free_product" | "percentage_discount" | "fixed_discount";
  reward_title: string;
  reward_value: number;
  reward_expiry_days: number | null;
  is_active: boolean;
}

export interface CouponView {
  id: string;
  code: string;
  title: string;
  discount_type: "percentage" | "fixed";
  discount_value: number;
  min_order_amount: number;
  times_redeemed: number;
  max_redemptions: number | null;
  valid_until: string | null;
  is_active: boolean;
}

export interface LoyaltyCardSummary {
  id: string;
  card_code: string;
  current_visits: number;
  lifetime_visits: number;
  points_balance: number;
  customer_name: string;
  customer_phone: string;
}

export function LoyaltyVendorPanel({
  categorySlug,
  initialProgram,
  initialCoupons,
  initialCards,
  migrationMissing = false,
}: {
  categorySlug: string | null;
  initialProgram: LoyaltyProgramView | null;
  initialCoupons: CouponView[];
  initialCards: LoyaltyCardSummary[];
  migrationMissing?: boolean;
}) {
  const router = useRouter();
  const defaultType =
    categorySlug === "car_wash" || categorySlug === "salon"
      ? "visit_based"
      : categorySlug === "clothing"
        ? "spend_milestone"
        : "points_based";

  const [name, setName] = useState(
    initialProgram?.name ??
      (categorySlug === "car_wash"
        ? "Car Wash Rewards Card"
        : categorySlug === "salon"
          ? "Salon Loyalty Card"
          : "LocalLoop Rewards")
  );
  const [programType, setProgramType] = useState<
    "visit_based" | "points_based" | "spend_milestone"
  >(initialProgram?.program_type ?? defaultType);
  const [visitsRequired, setVisitsRequired] = useState(
    String(initialProgram?.visits_required ?? (categorySlug === "salon" ? 7 : 10))
  );
  const [pointsPer100, setPointsPer100] = useState(
    String(initialProgram?.points_per_100 ?? 1)
  );
  const [pointsToRedeem, setPointsToRedeem] = useState(
    String(initialProgram?.points_to_redeem ?? 20)
  );
  const [spendMilestoneAmount, setSpendMilestoneAmount] = useState(
    String(initialProgram?.spend_milestone_amount ?? 2000)
  );
  const [minSpendPerVisit, setMinSpendPerVisit] = useState(
    String(initialProgram?.min_spend_per_visit ?? 100)
  );
  const [rewardType, setRewardType] = useState<
    "free_service" | "free_product" | "percentage_discount" | "fixed_discount"
  >(
    initialProgram?.reward_type ??
      (defaultType === "visit_based" ? "free_service" : "fixed_discount")
  );
  const [rewardTitle, setRewardTitle] = useState(
    initialProgram?.reward_title ??
      (categorySlug === "car_wash"
        ? "1 Free Basic Wash"
        : categorySlug === "salon"
          ? "1 Free Basic Haircut"
          : "₹100 Loyalty Reward")
  );
  const [rewardValue, setRewardValue] = useState(
    String(initialProgram?.reward_value ?? 100)
  );
  const [isActive, setIsActive] = useState(initialProgram?.is_active ?? true);

  // Coupon state
  const [coupons, setCoupons] = useState<CouponView[]>(initialCoupons);
  const [cCode, setCCode] = useState("");
  const [cTitle, setCTitle] = useState("");
  const [cType, setCType] = useState<"percentage" | "fixed">("percentage");
  const [cValue, setCValue] = useState("10");
  const [cMinOrder, setCMinOrder] = useState("200");
  const [cValidUntil, setCValidUntil] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function saveProgram(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      const res = await fetch("/api/loyalty/program", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          programType,
          visitsRequired: Number(visitsRequired) || 10,
          pointsPer100: Number(pointsPer100) || 1,
          pointsToRedeem: Number(pointsToRedeem) || 20,
          spendMilestoneAmount: Number(spendMilestoneAmount) || 2000,
          minSpendPerVisit: Number(minSpendPerVisit) || 0,
          rewardType,
          rewardTitle,
          rewardValue: Number(rewardValue) || 0,
          isActive,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to save loyalty program.");
        return;
      }

      setMessage("Loyalty program rules saved. All POS bills & QR scans use these rules.");
      router.refresh();
    } catch {
      setError("Network error saving loyalty program.");
    } finally {
      setBusy(false);
    }
  }

  async function createCoupon(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      const res = await fetch("/api/loyalty/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: cCode,
          title: cTitle,
          discountType: cType,
          discountValue: Number(cValue) || 0,
          minOrderAmount: Number(cMinOrder) || 0,
          validUntil: cValidUntil || null,
        }),
      });
      const data = (await res.json()) as { coupon?: CouponView; error?: string };
      if (!res.ok || !data.coupon) {
        setError(data.error ?? "Failed to create coupon.");
        return;
      }

      setCoupons((prev) => [data.coupon!, ...prev]);
      setCCode("");
      setCTitle("");
      setCValidUntil("");
      setMessage(`Coupon ${data.coupon.code} created.`);
      router.refresh();
    } catch {
      setError("Network error creating coupon.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleCoupon(c: CouponView) {
    const res = await fetch("/api/loyalty/coupons", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ couponId: c.id, isActive: !c.is_active }),
    });
    if (res.ok) {
      setCoupons((prev) =>
        prev.map((item) =>
          item.id === c.id ? { ...item, is_active: !c.is_active } : item
        )
      );
    }
  }

  if (migrationMissing) {
    return (
      <Card className="border-amber-200 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/30">
        <CardContent className="pt-6 pb-6 text-sm text-amber-900 dark:text-amber-200">
          Phase 7 loyalty & coupon tables are not installed yet. Run{" "}
          <code>supabase/migrations/0007_phase7_loyalty_qr_coupons.sql</code>{" "}
          in your Supabase SQL Editor.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {/* 1. QR Scanner */}
      <QrScannerPanel />

      {/* 2. Configure Loyalty Program */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-indigo-600" />
            <h2 className="font-semibold">Configure Loyalty Program</h2>
          </div>
          <p className="text-xs text-slate-500">
            All loyalty progress and reward unlocks are verified server-side
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveProgram} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1">
                <label className="text-xs font-medium">Program Name</label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Program Type</label>
                <select
                  value={programType}
                  onChange={(e) =>
                    setProgramType(e.target.value as typeof programType)
                  }
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="visit_based">
                    Visit-Based (e.g. 10 washes = 1 free)
                  </option>
                  <option value="points_based">
                    Points-Based (e.g. 1 pt per ₹100)
                  </option>
                  <option value="spend_milestone">
                    Spend Milestone (e.g. Spend ₹2,000 = ₹100 off)
                  </option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">
                  Min Spend per Visit ₹
                </label>
                <Input
                  type="number"
                  min="0"
                  value={minSpendPerVisit}
                  onChange={(e) => setMinSpendPerVisit(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-4">
              {programType === "visit_based" && (
                <div className="space-y-1">
                  <label className="text-xs font-medium">Visits Required</label>
                  <Input
                    type="number"
                    min="1"
                    value={visitsRequired}
                    onChange={(e) => setVisitsRequired(e.target.value)}
                  />
                </div>
              )}
              {programType === "points_based" && (
                <>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">
                      Points per ₹100
                    </label>
                    <Input
                      type="number"
                      min="0.1"
                      step="0.1"
                      value={pointsPer100}
                      onChange={(e) => setPointsPer100(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">
                      Points to Unlock Reward
                    </label>
                    <Input
                      type="number"
                      min="1"
                      value={pointsToRedeem}
                      onChange={(e) => setPointsToRedeem(e.target.value)}
                    />
                  </div>
                </>
              )}
              {programType === "spend_milestone" && (
                <div className="space-y-1">
                  <label className="text-xs font-medium">
                    Spend Milestone ₹
                  </label>
                  <Input
                    type="number"
                    min="1"
                    value={spendMilestoneAmount}
                    onChange={(e) => setSpendMilestoneAmount(e.target.value)}
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-medium">Reward Type</label>
                <select
                  value={rewardType}
                  onChange={(e) =>
                    setRewardType(e.target.value as typeof rewardType)
                  }
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="free_service">Free Service</option>
                  <option value="free_product">Free Product</option>
                  <option value="fixed_discount">Fixed Discount (₹)</option>
                  <option value="percentage_discount">
                    Percentage Discount (%)
                  </option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Reward Title</label>
                <Input
                  value={rewardTitle}
                  onChange={(e) => setRewardTitle(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Reward Value</label>
                <Input
                  type="number"
                  min="0"
                  value={rewardValue}
                  onChange={(e) => setRewardValue(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                Loyalty program active
              </label>
              <Button type="submit" disabled={busy}>
                Save Loyalty Program
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* 3. Coupons */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Ticket className="h-5 w-5 text-indigo-600" />
            <h2 className="font-semibold">Discount Coupons ({coupons.length})</h2>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={createCoupon}
            className="grid gap-3 rounded-xl border border-dashed border-slate-300 p-4 sm:grid-cols-6 dark:border-slate-700"
          >
            <Input
              placeholder="Code (SAVE50)"
              value={cCode}
              onChange={(e) => setCCode(e.target.value.toUpperCase())}
              required
            />
            <Input
              placeholder="Title (Weekend Offer)"
              value={cTitle}
              onChange={(e) => setCTitle(e.target.value)}
              required
            />
            <select
              value={cType}
              onChange={(e) => setCType(e.target.value as typeof cType)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="percentage">% Off</option>
              <option value="fixed">₹ Off</option>
            </select>
            <Input
              type="number"
              min="1"
              placeholder="Value"
              value={cValue}
              onChange={(e) => setCValue(e.target.value)}
              required
            />
            <Input
              type="number"
              min="0"
              placeholder="Min order ₹"
              value={cMinOrder}
              onChange={(e) => setCMinOrder(e.target.value)}
            />
            <Button type="submit" disabled={busy}>
              <Plus className="h-4 w-4" />
              Create
            </Button>
          </form>

          <div className="space-y-2">
            {coupons.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <code className="font-bold text-indigo-600">{c.code}</code>
                    <span className="font-medium">{c.title}</span>
                    <Badge variant={c.is_active ? "success" : "default"}>
                      {c.is_active ? "Active" : "Paused"}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500">
                    {c.discount_type === "percentage"
                      ? `${c.discount_value}% off`
                      : `₹${c.discount_value} off`}{" "}
                    · Min order ₹{c.min_order_amount} · Used {c.times_redeemed}
                    {c.max_redemptions ? `/${c.max_redemptions}` : ""} times
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => toggleCoupon(c)}
                >
                  {c.is_active ? "Pause" : "Activate"}
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 4. Active Loyalty Cards */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">
            Issued Customer Loyalty Cards ({initialCards.length})
          </h2>
        </CardHeader>
        <CardContent className="space-y-2">
          {initialCards.length === 0 ? (
            <p className="text-sm text-slate-500">
              Cards are created automatically when customers complete a bill or
              visit your Customer Portal.
            </p>
          ) : (
            initialCards.map((card) => (
              <div
                key={card.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
              >
                <div>
                  <span className="font-semibold">{card.customer_name}</span> (
                  {card.customer_phone}) · <code>{card.card_code}</code>
                </div>
                <span className="font-medium text-indigo-600">
                  Visits: {card.current_visits} (Total {card.lifetime_visits}) ·
                  Points: {card.points_balance}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
