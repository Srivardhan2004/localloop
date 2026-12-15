import { DashboardShell } from "@/components/layout/dashboard-shell";
import { CustomersMonitoringPanel } from "@/components/admin/customers-monitoring-panel";
import { SUPER_ADMIN_NAV } from "@/lib/admin/nav";
import { requireRole } from "@/lib/auth/rbac";

export const instant = false;

export default async function SuperAdminCustomersPage() {
  const user = await requireRole("super_admin");

  return (
    <DashboardShell
      role="super_admin"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel="Super Admin Console"
      title="Customer Account Monitoring"
      subtitle="Inspect customer engagement across LocalLoop and review suspicious activity"
      navItems={SUPER_ADMIN_NAV}
    >
      <CustomersMonitoringPanel />
    </DashboardShell>
  );
}
