"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Lock,
  Plus,
  Store,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { UserBusinessSummary } from "@/lib/auth/rbac";
import type { OwnerPlanQuotaSummary } from "@/lib/billing/subscriptions";

interface CategoryOption {
  slug: string;
  name: string;
}

export function OwnerBusinessesBar({
  businesses,
  activeBusinessId,
  quota,
  isSuperAdmin = false,
  categories = [],
}: {
  businesses: UserBusinessSummary[];
  activeBusinessId: string;
  quota: OwnerPlanQuotaSummary;
  isSuperAdmin?: boolean;
  categories?: CategoryOption[];
}) {
  const router = useRouter();
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [bizName, setBizName] = useState("");
  const [categorySlug, setCategorySlug] = useState(
    categories[0]?.slug ?? "car-wash"
  );
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Keep consistent slot order (Business 1, Business 2, Business 3...) and enforce maxBusinesses visibility
  const orderedBusinesses = businesses
    .slice()
    .sort((a, b) => (a.slotIndex ?? 99) - (b.slotIndex ?? 99));
  const visibleBusinesses = isSuperAdmin
    ? orderedBusinesses
    : orderedBusinesses.slice(0, quota.maxBusinesses);

  async function handleSelectBusiness(businessId: string) {
    if (businessId === activeBusinessId || switchingId) return;
    setSwitchingId(businessId);
    setError(null);
    try {
      const res = await fetch("/api/vendor/active-business", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessId }),
      });
      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        setError(d.error ?? "Could not switch business.");
        return;
      }
      router.refresh();
    } catch {
      setError("Network error while switching business.");
    } finally {
      setSwitchingId(null);
    }
  }

  async function handleCreateBusiness(e: React.FormEvent) {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    setError(null);

    try {
      const res = await fetch("/api/portal/create-business", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName: bizName,
          categorySlug,
          city,
          address,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to create additional business.");
        return;
      }
      setBizName("");
      setCity("");
      setAddress("");
      setShowAddForm(false);
      router.refresh();
    } catch {
      setError("Network error creating business.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <Card className="border-slate-200 bg-white dark:border-purple-500/30 dark:bg-[#100b1a]">
      <CardContent className="space-y-4 p-4 sm:p-5">
        {/* Top Row: Owner -> Businesses Hierarchy & Plan Limits */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant="info">Business Owner</Badge>
            <span className="text-slate-400 dark:text-[#9e8ec2]">→</span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {quota.tierLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 font-semibold text-blue-700 dark:border-purple-500/35 dark:bg-[#090611] dark:text-yellow-300">
              <Store className="h-3.5 w-3.5 text-orange-500 dark:text-yellow-400" />
              Businesses: {quota.businessCount} /{" "}
              {isSuperAdmin ? "∞" : quota.maxBusinesses}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-semibold text-emerald-700 dark:border-emerald-400/30 dark:bg-[#090611] dark:text-emerald-300">
              <Users className="h-3.5 w-3.5" />
              Staff: {quota.totalStaffCount} /{" "}
              {isSuperAdmin ? "∞" : quota.maxStaff}
            </span>

            {quota.canAddBusiness ? (
              <Button
                type="button"
                size="sm"
                onClick={() => setShowAddForm((v) => !v)}
              >
                <Plus className="h-3.5 w-3.5" />
                {showAddForm ? "Cancel" : "Add Business"}
              </Button>
            ) : !isSuperAdmin ? (
              <Link href="/vendor/billing">
                <Button type="button" size="sm" variant="outline">
                  <Lock className="h-3.5 w-3.5" />
                  Upgrade Plan
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            ) : null}
          </div>
        </div>

        {/* Business Pills: Business 1 (Car Wash), Business 2 (Gym), Business 3 (Shop)... */}
        <div className="flex flex-wrap items-center gap-2">
          {visibleBusinesses.map((biz, idx) => {
            const isActive = biz.id === activeBusinessId;
            const slotNum = biz.slotIndex ?? idx + 1;
            const catLabel = biz.category_name ?? "Business";
            const busy = switchingId === biz.id;

            return (
              <button
                key={biz.id}
                type="button"
                disabled={busy}
                onClick={() => void handleSelectBusiness(biz.id)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-left text-xs transition cursor-pointer ${
                  isActive
                    ? "ll-cta-primary border-transparent"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-400 hover:bg-blue-50/70 hover:text-blue-700 dark:border-purple-500/30 dark:bg-[#090611] dark:text-[#d8ceeb] dark:hover:border-yellow-400/60 dark:hover:bg-purple-500/15 dark:hover:text-yellow-300"
                }`}
              >
                <Building2 className="h-3.5 w-3.5 shrink-0" />
                <span>
                  <strong className="font-bold">Business {slotNum}:</strong>{" "}
                  {biz.name}{" "}
                  <span className="opacity-75">({catLabel})</span>
                </span>
                {isActive && (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                )}
              </button>
            );
          })}

          {!isSuperAdmin && quota.businessCount < quota.maxBusinesses && (
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-orange-300 bg-orange-50/60 px-3.5 py-2 text-xs font-medium text-orange-700 hover:bg-orange-100/70 dark:border-yellow-400/45 dark:bg-[#090611] dark:text-yellow-300 dark:hover:bg-purple-500/15 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Business {quota.businessCount + 1} ({quota.remainingBusinesses} slot
              {quota.remainingBusinesses === 1 ? "" : "s"} left)
            </button>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-400/40 dark:bg-rose-500/15 dark:text-rose-200">
            {error}
          </div>
        )}

        {/* Inline Add Business Form */}
        {showAddForm && categories.length > 0 && (
          <form
            onSubmit={handleCreateBusiness}
            className="grid gap-3 rounded-2xl border border-blue-200 bg-slate-50 p-4 dark:border-purple-500/35 dark:bg-[#090611] sm:grid-cols-4"
          >
            <div className="sm:col-span-4">
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                Add Business {quota.businessCount + 1} under your{" "}
                {quota.displayName} Membership
              </p>
              <p className="text-[11px] text-slate-500 dark:text-[#9e8ec2]">
                Basic supports 1 business (3 staff), Medium supports 3
                businesses (10 staff), and Premium supports 5–10 businesses
                (20–30 staff).
              </p>
            </div>
            <Input
              required
              value={bizName}
              onChange={(e) => setBizName(e.target.value)}
              placeholder="Business name (e.g. Sparkle Car Wash)"
            />
            <select
              value={categorySlug}
              onChange={(e) => setCategorySlug(e.target.value)}
              className="h-10 rounded-lg border px-3 text-sm"
            >
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
            <Input
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City / Town"
            />
            <div className="flex gap-2">
              <Input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Address (optional)"
                className="flex-1"
              />
              <Button type="submit" disabled={creating}>
                {creating ? "Adding..." : "Create"}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
