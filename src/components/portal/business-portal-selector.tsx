"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Mail,
  MessageSquarePlus,
  Phone,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  AnimatedTabBar,
  DirectionalSlide,
} from "@/components/ui/motion-primitives";
import { CUSTOM_MODULE_OPTIONS } from "@/lib/custom-requests/store";

interface CategoryOption {
  id: string;
  slug: string;
  name: string;
}

interface UserCustomRequestSummary {
  id: string;
  businessName: string;
  businessCategory: string;
  city: string;
  branchesNeeded: number;
  staffNeeded: number;
  requestedModules: string[];
  message: string;
  status: string;
  adminReply: string;
  implementationChecklist: Array<{ id: string; title: string; done: boolean }>;
  linkedBusinessName: string | null;
  createdAt: string;
  updatedAt: string;
}

export function BusinessPortalSelector({
  isSuperAdmin,
  hasBusiness,
  businessName,
  hasActiveMembership,
  isPendingMembership,
  defaultName,
  defaultEmail,
  defaultMobile,
  categories,
}: {
  isSuperAdmin: boolean;
  hasBusiness: boolean;
  businessName: string | null;
  hasActiveMembership: boolean;
  isPendingMembership: boolean;
  defaultName?: string;
  defaultEmail?: string;
  defaultMobile: string;
  categories: CategoryOption[];
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"owner" | "staff" | "custom">("owner");
  const [slideDir, setSlideDir] = useState<"left" | "right">("right");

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

  // Custom Business Request & Direct Contact form
  const [custOwnerName, setCustOwnerName] = useState(defaultName || "");
  const [custBizName, setCustBizName] = useState(businessName || "");
  const [custPhone, setCustPhone] = useState(defaultMobile || "");
  const [custEmail, setCustEmail] = useState(defaultEmail || "");
  const [custCity, setCustCity] = useState("");
  const [custCat, setCustCat] = useState(categories[0]?.slug ?? "custom");
  const [custBranches, setCustBranches] = useState("1");
  const [custStaff, setCustStaff] = useState("5");
  const [custModules, setCustModules] = useState<string[]>(["inventory", "pos", "loyalty"]);
  const [custMessage, setCustMessage] = useState("");
  const [custBusy, setCustBusy] = useState(false);
  const [custSuccess, setCustSuccess] = useState<string | null>(null);
  const [myCustomRequests, setMyCustomRequests] = useState<UserCustomRequestSummary[]>([]);
  const [loadedCustom, setLoadedCustom] = useState(false);

  async function loadMyCustomRequests() {
    try {
      const res = await fetch("/api/portal/custom-request", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setMyCustomRequests(json.requests ?? []);
      }
    } finally {
      setLoadedCustom(true);
    }
  }

  useEffect(() => {
    if (mode === "custom" && !loadedCustom) {
      void loadMyCustomRequests();
    }
  }, [mode, loadedCustom]);

  async function handleCustomSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCustSuccess(null);
    setCustBusy(true);
    try {
      const res = await fetch("/api/portal/custom-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerName: custOwnerName,
          businessName: custBizName,
          businessCategory: custCat,
          phone: custPhone,
          email: custEmail,
          city: custCity,
          branchesNeeded: Number(custBranches) || 1,
          staffNeeded: Number(custStaff) || 5,
          requestedModules: custModules,
          message: custMessage,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Unable to submit custom business request.");
        return;
      }
      setCustSuccess(json.message ?? "Custom setup request sent to Super Admin!");
      setCustMessage("");
      await loadMyCustomRequests();
    } catch {
      setError("Network error submitting custom request.");
    } finally {
      setCustBusy(false);
    }
  }

  function toggleModule(key: string) {
    setCustModules((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }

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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <AnimatedTabBar
          activeTab={mode}
          onChange={(next, dir) => {
            setMode(next);
            setSlideDir(dir);
            setError(null);
          }}
          tabs={[
            { id: "owner", label: "Business Owner" },
            { id: "staff", label: "Business Staff" },
            { id: "custom", label: "Custom Business" },
          ]}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => {
            setSlideDir("left");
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

        <button
          type="button"
          onClick={() => {
            setMode("custom");
            setError(null);
          }}
          className={`rounded-2xl border p-5 text-left transition-all cursor-pointer ${
            mode === "custom"
              ? "border-pink-500 bg-pink-500/15 ring-2 ring-pink-500/30"
              : "border-slate-200 hover:border-pink-400/50 dark:border-slate-800"
          }`}
        >
          <Sparkles className="h-6 w-6 text-pink-500" />
          <h2 className="mt-2 text-base font-bold">Custom Business</h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Need a custom dashboard or multi-shop plan? Reach Super Admin in-app.
          </p>
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <DirectionalSlide slideKey={mode} direction={slideDir}>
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
      ) : mode === "staff" ? (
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
      ) : (
        <div className="space-y-4">
          <Card className="border-pink-500/35">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 font-semibold">
                    <MessageSquarePlus className="h-4 w-4 text-pink-400" />
                    Custom Business Setup &amp; Direct Founder Contact
                  </h3>
                  <p className="mt-0.5 text-xs text-[#cbb8e6]">
                    Tell us your exact business workflow — we record your details, build your custom dashboard modules, and keep you updated right inside LocalLoop.
                  </p>
                </div>
                {isSuperAdmin && (
                  <Link href="/admin/custom-desk">
                    <Button size="sm" variant="secondary">
                      Open Admin Custom Desk
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-pink-500/25 bg-[#120420] p-3 text-xs">
                <span className="font-semibold text-pink-300">Direct Reach:</span>
                <a
                  href="tel:+918919655002"
                  className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-white hover:bg-white/20"
                >
                  <Phone className="h-3.5 w-3.5 text-emerald-400" />
                  +91 89196 55002
                </a>
                <a
                  href="mailto:Srivardhandyavanapelli4@gmail.com"
                  className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-white hover:bg-white/20"
                >
                  <Mail className="h-3.5 w-3.5 text-pink-300" />
                  Srivardhandyavanapelli4@gmail.com
                </a>
              </div>

              {custSuccess && (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 p-3 text-xs text-emerald-200">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{custSuccess}</span>
                </div>
              )}

              <form onSubmit={handleCustomSubmit} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    placeholder="Your Full Name"
                    value={custOwnerName}
                    onChange={(e) => setCustOwnerName(e.target.value)}
                    required
                  />
                  <Input
                    placeholder="Business / Shop Name"
                    value={custBizName}
                    onChange={(e) => setCustBizName(e.target.value)}
                    required
                  />
                  <Input
                    type="tel"
                    placeholder="10-digit WhatsApp / Mobile"
                    value={custPhone}
                    onChange={(e) => setCustPhone(e.target.value)}
                    required
                  />
                  <Input
                    type="email"
                    placeholder="Email (optional)"
                    value={custEmail}
                    onChange={(e) => setCustEmail(e.target.value)}
                  />
                  <Input
                    placeholder="City / Town"
                    value={custCity}
                    onChange={(e) => setCustCity(e.target.value)}
                    required
                  />
                  <select
                    value={custCat}
                    onChange={(e) => setCustCat(e.target.value)}
                    className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                    <option value="custom">Custom Industry / Other</option>
                  </select>
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    placeholder="Branches needed"
                    value={custBranches}
                    onChange={(e) => setCustBranches(e.target.value)}
                  />
                  <Input
                    type="number"
                    min={1}
                    max={200}
                    placeholder="Staff accounts needed"
                    value={custStaff}
                    onChange={(e) => setCustStaff(e.target.value)}
                  />
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-medium text-[#dfd2f2]">
                    Select Features / Modules You Need:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {CUSTOM_MODULE_OPTIONS.map((mod) => {
                      const active = custModules.includes(mod.key);
                      return (
                        <button
                          key={mod.key}
                          type="button"
                          onClick={() => toggleModule(mod.key)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                            active
                              ? "border-pink-400 bg-pink-500/25 text-white"
                              : "border-white/15 bg-white/5 text-[#cbb8e6]"
                          }`}
                        >
                          {active ? "✓ " : ""}
                          {mod.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <textarea
                  rows={3}
                  required
                  value={custMessage}
                  onChange={(e) => setCustMessage(e.target.value)}
                  placeholder="Describe your custom billing, QR, staff, inventory, or multi-branch requirement..."
                  className="w-full rounded-xl border border-pink-500/25 bg-[#120420] px-3 py-2 text-xs text-white placeholder:text-[#9c84be] focus:border-pink-400 focus:outline-none"
                />

                <Button type="submit" disabled={custBusy}>
                  {custBusy
                    ? "Sending to Super Admin..."
                    : "Send Custom Request to Super Admin"}
                </Button>
              </form>
            </CardContent>
          </Card>

          {myCustomRequests.length > 0 && (
            <Card>
              <CardHeader>
                <h4 className="text-sm font-semibold">
                  Your Custom Business Requests ({myCustomRequests.length})
                </h4>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {myCustomRequests.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-xl border border-pink-500/20 bg-[#120420] p-3 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-white">
                        {req.businessName} · {req.city}
                      </span>
                      <Badge
                        variant={
                          req.status === "live"
                            ? "success"
                            : req.status === "implementing"
                              ? "info"
                              : "warning"
                        }
                      >
                        {req.status.replace("_", " ").toUpperCase()}
                      </Badge>
                    </div>
                    <p className="text-[#cbb8e6]">{req.message}</p>
                    {req.adminReply && (
                      <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-emerald-200">
                        <strong>Founder Update:</strong> {req.adminReply}
                      </div>
                    )}
                    {req.implementationChecklist?.length > 0 && (
                      <div className="text-[11px] text-[#a992ca]">
                        Progress:{" "}
                        {req.implementationChecklist.filter((c) => c.done).length}/
                        {req.implementationChecklist.length} setup steps completed
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}
      </DirectionalSlide>
    </div>
  );
}
