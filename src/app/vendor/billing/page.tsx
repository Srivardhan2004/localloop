import { VendorBillingPanel } from "@/components/billing/vendor-billing-panel";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireRole } from "@/lib/auth/rbac";
import { getCategoryBlueprint } from "@/lib/business/categories";

export const instant = false;

export default async function VendorBillingPage() {
  const user = await requireRole("business_owner");
  const business = user.ownedBusinesses[0];
  const blueprint = getCategoryBlueprint(business?.category_slug);

  return (
    <DashboardShell
      role="business_owner"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={business?.category_name ?? "Vendor Workspace"}
      title="Subscription & Billing"
      subtitle="Manage your LocalLoop plan, pilot status, Razorpay renewals, and invoices"
      navItems={blueprint.defaultNav}
    >
      <VendorBillingPanel />
    </DashboardShell>
  );
}
