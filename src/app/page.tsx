import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ShieldCheck,
  Store,
  UserCheck,
  Users,
  AlertTriangle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getCurrentUserContext, getDashboardPathForRoles } from "@/lib/auth/rbac";
import {
  getSupabasePublicEnv,
  getSupabaseServiceRoleEnv,
} from "@/lib/supabase/env";

export const instant = false;

export default async function HomePage() {
  const user = await getCurrentUserContext();
  if (user) {
    redirect(getDashboardPathForRoles(user.roles));
  }

  const pub = getSupabasePublicEnv();
  const svc = getSupabaseServiceRoleEnv();

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col justify-center px-4 py-12">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Store className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">LocalLoop</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Local Business Management & Customer Retention Platform
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Link href="/login">
            <Button variant="outline">Sign in</Button>
          </Link>
          <Link href="/register">
            <Button>
              Get started
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </div>

      {/* Phase 1 Environment Status */}
      <Card className="mb-8">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
          <div className="flex items-center gap-3">
            {pub.isConfigured && svc.isConfigured ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-amber-600" />
            )}
            <div>
              <p className="text-sm font-semibold">
                Phase 1 Foundation Status
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {pub.isConfigured && svc.isConfigured
                  ? "Supabase environment variables are detected. Check /api/health to verify database migration."
                  : "Waiting for .env.local Supabase keys (NEXT_PUBLIC_SUPABASE_URL, ANON_KEY, SERVICE_ROLE_KEY)."}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={pub.isConfigured ? "success" : "warning"}>
              {pub.isConfigured ? "Supabase Public OK" : "Env Pending"}
            </Badge>
            <Link href="/api/health" target="_blank">
              <Button variant="ghost" size="sm">
                Check /api/health
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* Four RBAC Portals Overview */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="space-y-2 pt-6 pb-6">
            <div className="flex items-center justify-between">
              <Building2 className="h-5 w-5 text-indigo-600" />
              <Badge variant="info">/vendor</Badge>
            </div>
            <h2 className="font-semibold">Business Owner Dashboard</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Category-specific workspace for Grocery, Salon, Car Wash, Gym, and
              Medical Store owners.
            </p>
            <div className="pt-2">
              <Link
                href="/register?type=business_owner"
                className="text-xs font-medium text-indigo-600 hover:underline"
              >
                Register a business →
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-2 pt-6 pb-6">
            <div className="flex items-center justify-between">
              <Users className="h-5 w-5 text-indigo-600" />
              <Badge variant="info">/customer</Badge>
            </div>
            <h2 className="font-semibold">Customer Dashboard</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              One account for digital loyalty cards, QR codes, coupons, and
              purchase history across local shops.
            </p>
            <div className="pt-2">
              <Link
                href="/register?type=customer"
                className="text-xs font-medium text-indigo-600 hover:underline"
              >
                Join as a customer →
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-2 pt-6 pb-6">
            <div className="flex items-center justify-between">
              <UserCheck className="h-5 w-5 text-indigo-600" />
              <Badge variant="default">/employee</Badge>
            </div>
            <h2 className="font-semibold">Employee Dashboard</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Permission-scoped staff portal linked to the same business account
              for billing, QR scanning, and services.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-2 pt-6 pb-6">
            <div className="flex items-center justify-between">
              <ShieldCheck className="h-5 w-5 text-indigo-600" />
              <Badge variant="default">/admin</Badge>
            </div>
            <h2 className="font-semibold">Super Admin Dashboard</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Platform governance, business approvals, category management, and
              pilot monitoring.
            </p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
