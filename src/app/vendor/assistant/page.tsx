import { AssistantPanel } from "@/components/ai/assistant-panel";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireRole } from "@/lib/auth/rbac";
import { getCategoryBlueprint } from "@/lib/business/categories";

export const instant = false;

export default async function VendorAssistantPage() {
  const user = await requireRole("business_owner");
  const business = user.ownedBusinesses[0];
  const blueprint = getCategoryBlueprint(business?.category_slug);

  return (
    <DashboardShell
      role="business_owner"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={business?.category_name ?? "Vendor Workspace"}
      title="LocalLoop AI Business Assistant"
      subtitle="Ask plain-language questions backed exclusively by your live business database"
      navItems={blueprint.defaultNav}
    >
      <AssistantPanel />
    </DashboardShell>
  );
}
