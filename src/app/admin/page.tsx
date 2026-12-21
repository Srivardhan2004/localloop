import { DashboardShell } from "@/components/layout/dashboard-shell";
import { AdminSimOtpPanel } from "@/components/admin/admin-sim-otp-panel";
import {
  BusinessApprovalsPanel,
  type AdminBusinessRow,
} from "@/components/admin/business-approvals-panel";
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

      <AdminSimOtpPanel
        initialGateway={simGateway}
        initialWhatsappGateway={whatsappGateway}
        initialLogs={otpLogs}
      />

      <BusinessApprovalsPanel initialBusinesses={businesses} />
    </DashboardShell>
  );
}
