import { DashboardShell } from "@/components/layout/dashboard-shell";
import { CampaignsPanel } from "@/components/marketing/campaigns-panel";
import { requireRole } from "@/lib/auth/rbac";
import { getCategoryBlueprint } from "@/lib/business/categories";

export const instant = false;

export default async function VendorCampaignsPage() {
  const user = await requireRole("business_owner");
  const business = user.ownedBusinesses[0];
  const blueprint = getCategoryBlueprint(business?.category_slug);

  return (
    <DashboardShell
      role="business_owner"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={business?.category_name ?? "Vendor Workspace"}
      title="Customer Notifications & Campaigns"
      subtitle="Send consent-based festival, clearance, birthday, and re-engagement offers"
      navItems={blueprint.defaultNav}
    >
      <CampaignsPanel />
    </DashboardShell>
  );
}
