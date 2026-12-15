import { DashboardShell } from "@/components/layout/dashboard-shell";
import {
  BusinessSettingsPanel,
  type BranchItem,
} from "@/components/vendor/business-settings-panel";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/rbac";
import { getCategoryBlueprint } from "@/lib/business/categories";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function VendorSettingsPage() {
  const user = await requireRole("business_owner");
  const primaryBusiness = user.ownedBusinesses[0] ?? null;

  if (!primaryBusiness) {
    return (
      <DashboardShell
        role="business_owner"
        userName={user.fullName}
        userEmail={user.email}
        title="Business Settings"
        subtitle="Configure your profile and branches"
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
  const { data: branches } = await supabase
    .from("business_branches")
    .select("id, name, address, phone_e164, is_primary, is_active")
    .eq("business_id", primaryBusiness.id)
    .order("is_primary", { ascending: false })
    .order("created_at", { ascending: true });

  const blueprint = getCategoryBlueprint(primaryBusiness.category_slug);

  return (
    <DashboardShell
      role="business_owner"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={primaryBusiness.category_name ?? "Vendor Workspace"}
      title={`${primaryBusiness.name} — Setup & Branches`}
      subtitle="Update profile details, operating hours, module toggles, and branch locations"
      navItems={blueprint.defaultNav}
    >
      <BusinessSettingsPanel
        business={primaryBusiness}
        initialBranches={(branches ?? []) as BranchItem[]}
      />
    </DashboardShell>
  );
}
