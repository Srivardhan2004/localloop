"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface CategoryOption {
  id: string;
  slug: string;
  name: string;
}

export function BusinessPortalSelector({
  isSuperAdmin,
  hasBusiness,
  businessName,
  hasActiveMembership,
  isPendingMembership,
  defaultMobile,
  categories,
}: {
  isSuperAdmin: boolean;
  hasBusiness: boolean;
  businessName: string | null;
  hasActiveMembership: boolean;
  isPendingMembership: boolean;
  defaultMobile: string;
  categories: CategoryOption[];
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"owner" | "staff">("owner");

  // Create business form for users who originally signed up as Customer
  const [newBizName, setNewBizName] = useState("");
  const [newBizCat, setNewBizCat] = useState(categories[0]?.slug ?? "grocery");
  const [newBizCity, setNewBizCity] = useState("");
  const [newBizAddress, setNewBizAddress] = useState("");
  const [creatingBiz, setCreatingBiz] = useState(false);

  // Staff portal verification form
  const [staffBizId, setStaffBizId] = useState("");
  const [staffMobile, setStaffMobile] = useState(defaultMobile);
  const [staffPassword, setStaffPassword] = useState("");
  const [staffRoleTitle, setStaffRoleTitle] = useState("Cashier");
  const [staffBusy, setStaffBusy] = useState(false);
  const [staffPendingMsg, setStaffPendingMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleCreateBusiness(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCreatingBiz(true);
    try {
      const res = await fetch("/api/portal/create-business", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName: newBizName,
          categorySlug: newBizCat,
          city: newBizCity,
          address: newBizAddress,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to create business profile.");
        return;
      }
      router.push("/vendor/billing");
      router.refresh();
    } catch {
      setError("Network error creating business.");
    } finally {
      setCreatingBiz(false);
    }
  }

  async function handleStaffSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStaffPendingMsg(null);
    setStaffBusy(true);
    try {
      const res = await fetch("/api/staff/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId: staffBizId,
          mobile: staffMobile,
          password: staffPassword,
          roleTitle: staffRoleTitle,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Unable to access Staff Dashboard.");
        return;
      }
      if (json.status === "active" && json.redirectTo) {
        router.push(json.redirectTo);
        router.refresh();
        return;
      }
      setStaffPendingMsg(
        json.message ?? "Waiting for approval from your Business Owner."
      );
    } catch {
      setError("Network error verifying staff access.");
    } finally {
      setStaffBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => {
            setMode("owner");
            setError(null);
          }}
          className={`rounded-2xl border p-5 text-left transition-all cursor-pointer ${
            mode === "owner"
              ? "border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-600/20 dark:border-indigo-400 dark:bg-indigo-950/30"
              : "border-slate-200 hover:border-slate-300 dark:border-slate-800"
          }`}
        >
          <Building2 className="h-6 w-6 text-indigo-600" />
          <h2 className="mt-2 text-base font-bold">Business Owner</h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {isSuperAdmin
              ? "Super Admin direct access to Owner Dashboard"
              : "Requires Basic, Medium, or Premium membership"}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode("staff");
            setError(null);
          }}
          className={`rounded-2xl border p-5 text-left transition-all cursor-pointer ${
            mode === "staff"
              ? "border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-600/20 dark:border-indigo-400 dark:bg-indigo-950/30"
              : "border-slate-200 hover:border-slate-300 dark:border-slate-800"
          }`}
        >
          <UserCheck className="h-6 w-6 text-indigo-600" />
          <h2 className="mt-2 text-base font-bold">Business Staff</h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {isSuperAdmin
              ? "Super Admin direct access to Staff Dashboard"
              : "Enter Business ID, mobile number & password"}
          </p>
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {mode === "owner" ? (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">
                Business Owner Access {businessName ? `· ${businessName}` : ""}
              </h3>
              {isSuperAdmin ? (
                <Badge variant="success">Super Admin Direct Access</Badge>
              ) : hasActiveMembership ? (
                <Badge variant="success">Membership Active</Badge>
              ) : (
                <Badge variant="warning">Membership Required</Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {isSuperAdmin || hasActiveMembership ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {isSuperAdmin
                      ? "Super Admin has direct access without payment."
                      : "Your paid membership is active!"}
                  </span>
                </div>
                <Link href="/vendor">
                  <Button>
                    Open Business Owner Dashboard
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </div>
            ) : hasBusiness ? (
              <div className="space-y-4">
                {isPendingMembership ? (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-amber-900">
                    <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                    <p className="text-xs">
                      <strong>UTR Payment Submitted:</strong> Your Business Owner
                      dashboard will be visible within 24 hours after paying the
                      subscription and Super Admin approval.
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-3 md:grid-cols-3 text-xs">
                    <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                      <p className="font-bold">Basic · ₹299/mo</p>
                      <p className="text-slate-500">1 Business · up to 3 Staff</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                      <p className="font-bold">Medium · ₹499/mo</p>
                      <p className="text-slate-500">Up to 3 Businesses · 10 Staff</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                      <p className="font-bold">Premium · ₹999/mo</p>
                      <p className="text-slate-500">5–10 Businesses · 20–30 Staff</p>
                    </div>
                  </div>
                )}
                <Link href="/vendor/billing">
                  <Button>
                    {isPendingMembership
                      ? "View Payment Status (/vendor/billing)"
                      : "Pay Membership & Unlock Dashboard"}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </div>
            ) : (
              <form onSubmit={handleCreateBusiness} className="space-y-4">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Choose your Business Owner membership plan and create your
                  business profile to proceed to payment:
                </p>
                <div className="grid gap-3 md:grid-cols-3 text-xs">
                  <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <p className="font-bold">Basic · ₹299/mo</p>
                    <p className="text-slate-500">1 Business · up to 3 Staff</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <p className="font-bold">Medium · ₹499/mo</p>
                    <p className="text-slate-500">3 Businesses · up to 10 Staff</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <p className="font-bold">Premium · ₹999/mo</p>
                    <p className="text-slate-500">5–10 Businesses · 20–30 Staff</p>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    placeholder="Business Name"
                    value={newBizName}
                    onChange={(e) => setNewBizName(e.target.value)}
                    required
                  />
                  <select
                    value={newBizCat}
                    onChange={(e) => setNewBizCat(e.target.value)}
                    className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <Input
                    placeholder="City / Town"
                    value={newBizCity}
                    onChange={(e) => setNewBizCity(e.target.value)}
                    required
                  />
                  <Input
                    placeholder="Address (optional)"
                    value={newBizAddress}
                    onChange={(e) => setNewBizAddress(e.target.value)}
                  />
                </div>
                <Button type="submit" disabled={creatingBiz}>
                  {creatingBiz
                    ? "Saving Business..."
                    : "Save Business & Continue to Membership Payment"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">Business Staff Portal Login</h3>
              {isSuperAdmin && (
                <Badge variant="success">Super Admin Direct Access</Badge>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {isSuperAdmin ? (
              <div className="space-y-3 text-sm">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Super Admin can open Staff Dashboard directly.</span>
                </div>
                <Link href="/employee">
                  <Button>
                    Open Staff Dashboard
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </div>
            ) : (
              <form onSubmit={handleStaffSubmit} className="space-y-4">
                {staffPendingMsg && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>{staffPendingMsg}</span>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium">
                      Business ID (given by your Business Owner)
                    </label>
                    <Input
                      placeholder="e.g. sri-sai-kirana-mart-demo"
                      value={staffBizId}
                      onChange={(e) => setStaffBizId(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">
                      Staff Registered Mobile Number
                    </label>
                    <Input
                      type="tel"
                      placeholder="10-digit staff mobile"
                      value={staffMobile}
                      onChange={(e) => setStaffMobile(e.target.value)}
                      required
                    />
                    <p className="mt-1 text-[11px] text-slate-400">
                      Switches cleanly to that staff member&apos;s session after password verification.
                    </p>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">
                      Account Password
                    </label>
                    <Input
                      type="password"
                      placeholder="Verify your password"
                      value={staffPassword}
                      onChange={(e) => setStaffPassword(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">
                      Staff Role (for new approval request)
                    </label>
                    <Input
                      placeholder="e.g. Cashier / Stylist"
                      value={staffRoleTitle}
                      onChange={(e) => setStaffRoleTitle(e.target.value)}
                    />
                  </div>
                </div>

                <Button type="submit" disabled={staffBusy}>
                  {staffBusy
                    ? "Checking Staff Access..."
                    : "Verify & Open Staff Dashboard"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
