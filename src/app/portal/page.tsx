import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  Building2,
  ShieldCheck,
  Store,
  UserRound,
} from "lucide-react";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { isAuthorizedSuperAdminIdentity } from "@/lib/auth/super-admin";

export const instant = false;

export default async function PortalHubPage() {
  const user = await getCurrentUserContext();
  if (!user) {
    redirect("/login");
  }

  const isSuperAdmin = isAuthorizedSuperAdminIdentity(user.email, user.phoneE164);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col justify-center px-4 py-12">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6 dark:border-purple-500/25">
        <div className="flex items-center gap-3">
          <div className="ll-logo-badge flex h-11 w-11 items-center justify-center rounded-xl">
            <Store className="h-6 w-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">LocalLoop</h1>
              <Badge variant={isSuperAdmin ? "success" : "info"}>
                {isSuperAdmin ? "Super Admin Account" : "User Account"}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-[#9e8ec2]">
              Signed in as <strong>{user.fullName}</strong> (
              {user.phoneE164 ?? user.email})
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <LanguageSwitcher />
          <ThemeSwitcher />
          <SignOutButton />
        </div>
      </div>

      <div className="mb-6">
        <h2 className="text-lg font-semibold">
          Choose which portal you want to open
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {isSuperAdmin
            ? "As Super Admin, you have direct access to all 3 portals: Super Admin Portal, Business (Owner & Staff), and Customer."
            : "Select Business (Owner or Staff) or Customer Dashboard."}
        </p>
      </div>

      <div
        className={`grid gap-6 ${
          isSuperAdmin ? "md:grid-cols-3" : "md:grid-cols-2"
        }`}
      >
        {isSuperAdmin && (
          <Card className="border-orange-300 bg-gradient-to-b from-orange-50/70 to-white shadow-xl dark:border-yellow-400/50 dark:from-[#1d1233] dark:to-[#100b1a]">
            <CardHeader>
              <div className="flex items-center justify-between">
                <ShieldCheck className="h-7 w-7 text-orange-600 dark:text-yellow-400" />
                <Badge variant="warning">Super Admin Only</Badge>
              </div>
              <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
                Super Admin Portal
              </h3>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <p className="text-slate-600 dark:text-slate-300">
                Approve businesses, verify owner membership payments with 1 click,
                inspect net worth, staff sales, orders &amp; customers.
              </p>
              <Link href="/admin" className="block">
                <Button className="w-full">
                  Open Super Admin Portal
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <Building2 className="h-7 w-7 text-indigo-600" />
              <Badge variant="info">Owner or Staff</Badge>
            </div>
            <h3 className="mt-2 text-lg font-bold">Business Portal</h3>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <p className="text-slate-600 dark:text-slate-300">
              {isSuperAdmin
                ? "Direct access to Business Owner Dashboard & Staff POS / QR workflows."
                : "Choose Business Owner (Basic / Medium / Premium membership) or Business Staff (enter Business ID & password)."}
            </p>
            <Link href="/portal/business" className="block">
              <Button className="w-full" variant={isSuperAdmin ? "outline" : "primary"}>
                Open Business Options
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <UserRound className="h-7 w-7 text-emerald-600" />
              <Badge variant="success">Loyalty &amp; Bills</Badge>
            </div>
            <h3 className="mt-2 text-lg font-bold">Customer Dashboard</h3>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <p className="text-slate-600 dark:text-slate-300">
              View your digital loyalty QR, shop rewards, coupons, purchase
              receipts, total savings, and offers.
            </p>
            <Link href="/customer" className="block">
              <Button className="w-full" variant="outline">
                Open Customer Dashboard
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
