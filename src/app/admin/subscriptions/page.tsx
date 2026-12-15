import { AdminSubscriptionsPanel } from "@/components/admin/admin-subscriptions-panel";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { SUPER_ADMIN_NAV } from "@/lib/admin/nav";
import { requireRole } from "@/lib/auth/rbac";

export const instant = false;

export default async function SuperAdminSubscriptionsPage() {
  const user = await requireRole("super_admin");

  return (
    <DashboardShell
      role="super_admin"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel="Super Admin Console"
      title="Subscriptions, Pricing & Razorpay Billing"
      subtitle="Modify subscription plans, manage business pilot/paid access, and review platform MRR"
      navItems={SUPER_ADMIN_NAV}
    >
      <AdminSubscriptionsPanel />
    </DashboardShell>
  );
}
