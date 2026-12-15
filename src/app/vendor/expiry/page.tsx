import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ExpiryPanel } from "@/components/inventory/expiry-panel";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/rbac";
import { getCategoryBlueprint } from "@/lib/business/categories";
import {
  fetchBusinessInventorySnapshot,
  getInventoryActorContext,
} from "@/lib/inventory/access";

export const instant = false;

export default async function VendorExpiryPage() {
  const user = await requireRole("business_owner");
  const primaryBusiness = user.ownedBusinesses[0] ?? null;

  if (!primaryBusiness) {
    return (
      <DashboardShell
        role="business_owner"
        userName={user.fullName}
        userEmail={user.email}
        title="Expiry Alert Centre"
        subtitle="Monitor expiring and expired batches"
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

  const access = await getInventoryActorContext();
  if (!access.ok) {
    return null;
  }

  const snapshot = await fetchBusinessInventorySnapshot(access.actor);
  const blueprint = getCategoryBlueprint(primaryBusiness.category_slug);

  return (
    <DashboardShell
      role="business_owner"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={primaryBusiness.category_name ?? "Retail Workspace"}
      title={`${primaryBusiness.name} — Expiry Alert Centre`}
      subtitle="Review FEFO batches expiring in 3, 7, 15, or 30 days and approve clearance discounts"
      navItems={blueprint.defaultNav}
    >
      <ExpiryPanel initialSnapshot={snapshot} />
    </DashboardShell>
  );
}
