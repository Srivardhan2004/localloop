import { DashboardShell } from "@/components/layout/dashboard-shell";
import {
  EmployeesPanel,
  type EmployeeListItem,
} from "@/components/vendor/employees-panel";
import type { BranchItem } from "@/components/vendor/business-settings-panel";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/rbac";
import type { EmployeePermissions } from "@/lib/auth/roles";
import { isAuthorizedSuperAdminIdentity } from "@/lib/auth/super-admin";
import { getOwnerQuotaContext } from "@/lib/billing/owner-quota";
import { getCategoryBlueprint } from "@/lib/business/categories";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function VendorEmployeesPage() {
  const user = await requireRole("business_owner");
  const primaryBusiness = user.ownedBusinesses[0] ?? null;

  if (!primaryBusiness) {
    return (
      <DashboardShell
        role="business_owner"
        userName={user.fullName}
        userEmail={user.email}
        title="Staff & Permissions"
        subtitle="Manage employee accounts"
        navItems={[{ label: "Overview", href: "/vendor" }]}
      >
        <Card>
          <CardContent className="pt-6 pb-6 text-sm text-slate-600">
            No business profile found.
          </CardContent>
        </Card>
      </DashboardShell>
    );
  }

  const supabase = await createClient();
  const admin = createAdminClient();
  const isSuperAdmin = isAuthorizedSuperAdminIdentity(user.email, user.phoneE164);

  const [{ data: branchRows }, { data: empRows }, ownerQuotaCtx] =
    await Promise.all([
      supabase
        .from("business_branches")
        .select("id, name, address, phone_e164, is_primary, is_active")
        .eq("business_id", primaryBusiness.id)
        .eq("is_active", true)
        .order("is_primary", { ascending: false }),
      admin
        .from("business_employees")
        .select(
          "id, user_id, branch_id, role_title, status, permissions, user_profiles!business_employees_user_id_fkey(full_name, email, phone_e164), business_branches(name)"
        )
        .eq("business_id", primaryBusiness.id)
        .order("created_at", { ascending: false }),
      getOwnerQuotaContext(user.userId, isSuperAdmin),
    ]);

  const employees: EmployeeListItem[] = (empRows ?? []).map((row) => {
    const profile = Array.isArray(row.user_profiles)
      ? row.user_profiles[0]
      : row.user_profiles;
    const branch = Array.isArray(row.business_branches)
      ? row.business_branches[0]
      : row.business_branches;

    return {
      id: row.id,
      user_id: row.user_id,
      branch_id: row.branch_id,
      branch_name: branch?.name ?? "All / Main",
      role_title: row.role_title,
      status: row.status,
      permissions: row.permissions as EmployeePermissions,
      full_name: profile?.full_name ?? "Staff Member",
      email: profile?.email ?? null,
      phone_e164: profile?.phone_e164 ?? null,
    };
  });

  const blueprint = getCategoryBlueprint(primaryBusiness.category_slug);

  return (
    <DashboardShell
      role="business_owner"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={primaryBusiness.category_name ?? "Vendor Workspace"}
      title={`${primaryBusiness.name} — Staff & Permissions`}
      subtitle="Invite employees and control which dashboard features each staff member can access"
      navItems={blueprint.defaultNav}
    >
      <EmployeesPanel
        businessIdCode={primaryBusiness.slug}
        businessUuid={primaryBusiness.id}
        initialEmployees={employees}
        branches={(branchRows ?? []) as BranchItem[]}
        planQuota={ownerQuotaCtx.quota}
        isSuperAdmin={isSuperAdmin}
      />
    </DashboardShell>
  );
}
