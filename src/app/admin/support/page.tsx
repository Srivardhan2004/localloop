import { DashboardShell } from "@/components/layout/dashboard-shell";
import { SupportAuditPanel } from "@/components/admin/support-audit-panel";
import { SUPER_ADMIN_NAV } from "@/lib/admin/nav";
import { requireRole } from "@/lib/auth/rbac";

export const instant = false;

export default async function SuperAdminSupportPage() {
  const user = await requireRole("super_admin");

  return (
    <DashboardShell
      role="super_admin"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel="Super Admin Console"
      title="Support Tickets, Pilot Config & Audit Logs"
      subtitle="Manage support requests, global pilot limits, and governance audit logs"
      navItems={SUPER_ADMIN_NAV}
    >
      <SupportAuditPanel />
    </DashboardShell>
  );
}
