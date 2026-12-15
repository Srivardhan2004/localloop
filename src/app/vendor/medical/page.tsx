import { DashboardShell } from "@/components/layout/dashboard-shell";
import { MedicalPanel } from "@/components/medical/medical-panel";
import { requireRole } from "@/lib/auth/rbac";
import { getCategoryBlueprint } from "@/lib/business/categories";

export const instant = false;

export default async function VendorMedicalPage() {
  const user = await requireRole("business_owner");
  const business = user.ownedBusinesses[0];
  const blueprint = getCategoryBlueprint(business?.category_slug);

  return (
    <DashboardShell
      role="business_owner"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={business?.category_name ?? "Medical Store"}
      title="Pharmacy Batches, Expiry & Sale Safeguards"
      subtitle="Manage medicines, batch numbers, Schedule H/H1 flags, and recall blocks"
      navItems={blueprint.defaultNav}
    >
      <MedicalPanel />
    </DashboardShell>
  );
}
