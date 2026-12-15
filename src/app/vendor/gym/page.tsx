import { GymPanel } from "@/components/gym/gym-panel";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireRole } from "@/lib/auth/rbac";
import { getCategoryBlueprint } from "@/lib/business/categories";

export const instant = false;

export default async function VendorGymPage() {
  const user = await requireRole("business_owner");
  const business = user.ownedBusinesses[0];
  const blueprint = getCategoryBlueprint(business?.category_slug);

  return (
    <DashboardShell
      role="business_owner"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={business?.category_name ?? "Gym & Fitness"}
      title="Gym Memberships, Attendance & Renewals"
      subtitle="Manage member plans, daily check-ins, trainer assignments, and referral rewards"
      navItems={blueprint.defaultNav}
    >
      <GymPanel isOwner={true} />
    </DashboardShell>
  );
}
