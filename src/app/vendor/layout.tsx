import Link from "next/link";
import { headers } from "next/headers";
import { Clock, Lock } from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/rbac";
import { isAuthorizedSuperAdminIdentity } from "@/lib/auth/super-admin";
import {
  computeMembershipCountdown,
  isMembershipActive,
} from "@/lib/billing/subscriptions";
import { createAdminClient } from "@/lib/supabase/admin";

export const instant = false;

export default async function VendorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireRole("business_owner");
  const isSuperAdmin = isAuthorizedSuperAdminIdentity(user.email, user.phoneE164);

  if (isSuperAdmin) {
    return <>{children}</>;
  }

  const hdrs = await headers();
  const currentPath = hdrs.get("x-current-path") ?? "/vendor";
  const isBillingRoute =
    currentPath === "/vendor/billing" ||
    currentPath.startsWith("/vendor/billing/");

  if (isBillingRoute) {
    return <>{children}</>;
  }

  const primaryBusiness = user.ownedBusinesses[0] ?? null;
  if (!primaryBusiness) {
    return (
      <DashboardShell
        role="business_owner"
        userName={user.fullName}
        userEmail={user.email}
        portalLabel="Membership Required"
        title="Business Owner Membership"
        subtitle="Create a business profile and activate a membership plan to unlock your dashboard"
        navItems={[
          { label: "Switch Portal", href: "/portal" },
          { label: "Membership Billing", href: "/vendor/billing" },
        ]}
      >
        <Card className="border-amber-200 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/20">
          <CardContent className="space-y-3 pt-6 pb-6 text-sm">
            <p className="font-semibold">No Business Profile Found</p>
            <p className="text-slate-600 dark:text-slate-300">
              Open the Business Portal to set up your business and choose Basic
              (1 business, 3 staff), Medium (3 businesses, 10 staff), or Premium
              (5–10 businesses, 20–30 staff).
            </p>
            <Link href="/portal/business">
              <Button>Open Business Portal</Button>
            </Link>
          </CardContent>
        </Card>
      </DashboardShell>
    );
  }

  const admin = createAdminClient();
  const { data: subRows } = await admin
    .from("subscriptions")
    .select("plan_name, status, ends_at")
    .eq("business_id", primaryBusiness.id)
    .order("created_at", { ascending: false })
    .limit(10);

  const subscriptions = subRows ?? [];
  const hasPaidMembership = isMembershipActive(subscriptions);

  if (hasPaidMembership) {
    return <>{children}</>;
  }

  const countdown = computeMembershipCountdown({
    subscriptions,
    pilotMode: false,
  });

  return (
    <DashboardShell
      role="business_owner"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel="Membership Required"
      title={`${primaryBusiness.name} — Activate Membership`}
      subtitle="Paid membership + Super Admin approval unlocks the Business Owner dashboard"
      navItems={[
        { label: "Pay Membership", href: "/vendor/billing" },
        { label: "Switch Portal", href: "/portal" },
      ]}
    >
      <Card
        className={
          countdown.state === "pending_verification"
            ? "border-amber-300 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/20"
            : "border-indigo-200 bg-indigo-50/40 dark:border-indigo-900 dark:bg-indigo-950/20"
        }
      >
        <CardContent className="space-y-4 pt-6 pb-6 text-sm">
          <div className="flex items-start gap-3">
            {countdown.state === "pending_verification" ? (
              <Clock className="mt-0.5 h-6 w-6 shrink-0 text-amber-600" />
            ) : (
              <Lock className="mt-0.5 h-6 w-6 shrink-0 text-indigo-600" />
            )}
            <div className="space-y-1">
              <h2 className="text-lg font-bold">
                {countdown.state === "pending_verification"
                  ? "Payment Submitted — Verification Within 24 Hours"
                  : "Membership Required to Open Business Owner Dashboard"}
              </h2>
              <p className="text-slate-600 dark:text-slate-300">
                {countdown.state === "pending_verification"
                  ? "Your Business Owner dashboard will be visible within 24 hours after paying the subscription and Super Admin approval."
                  : "Choose Basic (1 business · 3 staff), Medium (3 businesses · 10 staff), or Premium (5–10 businesses · 20–30 staff), scan Super Admin's UPI QR, and submit your UTR."}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/vendor/billing">
              <Button>
                {countdown.state === "pending_verification"
                  ? "View Payment Status"
                  : "Choose Plan & Pay Membership"}
              </Button>
            </Link>
            <Link href="/portal/business">
              <Button variant="outline">Back to Business Portal</Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </DashboardShell>
  );
}
