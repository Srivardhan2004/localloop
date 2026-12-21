import Link from "next/link";
import { ArrowRight, MessageCircle, Smartphone } from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import {
  BusinessApprovalsPanel,
  type AdminBusinessRow,
} from "@/components/admin/business-approvals-panel";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SUPER_ADMIN_NAV } from "@/lib/admin/nav";
import { requireRole } from "@/lib/auth/rbac";
import {
  getPhoneSimGatewayConfig,
  getWhatsAppOtpGatewayConfig,
  listAutomatedOtpLogs,
} from "@/lib/messaging/phone-sim-otp";
import { createAdminClient } from "@/lib/supabase/admin";

export const instant = false;

export default async function SuperAdminDashboardPage() {
  const user = await requireRole("super_admin");
  const admin = createAdminClient();

  const [
    { data: businessRows },
    { count: customerCount },
    { count: categoryCount },
    simGateway,
    whatsappGateway,
    otpLogs,
  ] = await Promise.all([
    admin
      .from("businesses")
      .select(
        "id, name, slug, city, phone_e164, email, branch_count, approval_status, pilot_mode, created_at, business_categories(slug, name), user_profiles!businesses_owner_id_fkey(full_name, email)"
      )
      .order("created_at", { ascending: false }),
    admin.from("customers").select("id", { count: "exact" }).limit(1),
    admin
      .from("business_categories")
      .select("id", { count: "exact" })
      .limit(1),
    Promise.resolve(getPhoneSimGatewayConfig()),
    Promise.resolve(getWhatsAppOtpGatewayConfig()),
    listAutomatedOtpLogs(),
  ]);

  const businesses: AdminBusinessRow[] = (businessRows ?? []).map((b) => {
    const cat = Array.isArray(b.business_categories)
      ? b.business_categories[0]
      : b.business_categories;
    const owner = Array.isArray(b.user_profiles)
      ? b.user_profiles[0]
      : b.user_profiles;

    return {
      id: b.id,
      name: b.name,
      slug: b.slug,
      city: b.city,
      phone_e164: b.phone_e164,
      email: b.email,
      branch_count: b.branch_count,
      approval_status: b.approval_status,
      pilot_mode: b.pilot_mode,
      created_at: b.created_at,
      category_slug: cat?.slug ?? null,
      category_name: cat?.name ?? "Uncategorized",
      owner_name: owner?.full_name ?? "Owner",
      owner_email: owner?.email ?? null,
    };
  });

  const pendingCount = businesses.filter(
    (b) => b.approval_status === "pending"
  ).length;
  const approvedCount = businesses.filter(
    (b) => b.approval_status === "approved"
  ).length;

  return (
    <DashboardShell
      role="super_admin"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel="Super Admin Console"
      title="Platform Governance & Approvals"
      subtitle="Review local businesses, manage onboarding approvals, and monitor pilot categories"
      navItems={SUPER_ADMIN_NAV}
    >
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Total Businesses
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{businesses.length}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Pending Approval
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-amber-600">{pendingCount}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Approved Active
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-emerald-600">
              {approvedCount}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Customers / Categories
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">
              {customerCount ?? 0}
              <span className="text-sm font-normal text-slate-400">
                {" "}
                / {categoryCount ?? 0} cats
              </span>
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="mb-6 border-pink-500/35">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#8e11ba] to-[#e11d74] text-white">
              <Smartphone className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">
                OTP, SMS &amp; WhatsApp Messaging Console ({otpLogs.length}{" "}
                recent)
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <Badge variant={simGateway.isConfigured ? "success" : "warning"}>
                  {simGateway.isConfigured
                    ? `SMS Auto-Active (${simGateway.senderPhone})`
                    : "SMS Off"}
                </Badge>
                <Badge
                  variant={
                    whatsappGateway.isConfigured ? "success" : "warning"
                  }
                >
                  <MessageCircle className="mr-1 h-3 w-3" />
                  {whatsappGateway.isConfigured
                    ? `WhatsApp Auto-Active`
                    : "WhatsApp Off"}
                </Badge>
              </div>
            </div>
          </div>

          <Link
            href="/admin/otp-logs"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#8e11ba] to-[#e11d74] px-3.5 text-xs font-semibold text-white hover:brightness-110"
          >
            Open OTP &amp; Login Logs
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardContent>
      </Card>

      <BusinessApprovalsPanel initialBusinesses={businesses} />
    </DashboardShell>
  );
}
