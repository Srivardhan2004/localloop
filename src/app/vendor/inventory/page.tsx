import { DashboardShell } from "@/components/layout/dashboard-shell";
import { InventoryPanel } from "@/components/inventory/inventory-panel";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/rbac";
import { getCategoryBlueprint } from "@/lib/business/categories";
import {
  fetchBusinessInventorySnapshot,
  getInventoryActorContext,
} from "@/lib/inventory/access";

export const instant = false;

export default async function VendorInventoryPage() {
  const user = await requireRole("business_owner");
  const primaryBusiness = user.ownedBusinesses[0] ?? null;

  if (!primaryBusiness) {
    return (
      <DashboardShell
        role="business_owner"
        userName={user.fullName}
        userEmail={user.email}
        title="Inventory Management"
        subtitle="Manage products, variants, and batches"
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
      title={`${primaryBusiness.name} — Inventory & Batches`}
      subtitle="Add products manually, import via Excel/CSV, track variants, and adjust stock in FEFO order"
      navItems={blueprint.defaultNav}
    >
      <InventoryPanel
        initialSnapshot={snapshot}
        expiryPageHref="/vendor/expiry"
      />
    </DashboardShell>
  );
}
