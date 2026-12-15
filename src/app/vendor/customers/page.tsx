import { DashboardShell } from "@/components/layout/dashboard-shell";
import {
  CustomersPanel,
  type CrmCustomerRow,
} from "@/components/crm/customers-panel";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/rbac";
import { getCategoryBlueprint } from "@/lib/business/categories";
import {
  classifyCustomerSegments,
  computeCrmSummary,
} from "@/lib/crm/segmentation";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function VendorCustomersPage() {
  const user = await requireRole("business_owner");
  const primaryBusiness = user.ownedBusinesses[0] ?? null;

  if (!primaryBusiness) {
    return (
      <DashboardShell
        role="business_owner"
        userName={user.fullName}
        userEmail={user.email}
        title="Customer CRM"
        subtitle="Manage customers and consent"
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
  const { data, error } = await supabase
    .from("customer_business_links")
    .select(
      "id, phone_e164, full_name, email, birthday, total_visits, total_spent, first_visit_at, last_visit_at, preferences, marketing_consent, whatsapp_consent, sms_consent, email_consent"
    )
    .eq("business_id", primaryBusiness.id)
    .order("last_visit_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  const now = new Date();
  const customers: CrmCustomerRow[] = (data ?? []).map((row) => {
    const cls = classifyCustomerSegments(
      {
        total_visits: row.total_visits,
        total_spent: Number(row.total_spent) || 0,
        last_visit_at: row.last_visit_at,
        first_visit_at: row.first_visit_at,
        marketing_consent: row.marketing_consent,
      },
      now
    );

    return {
      ...row,
      total_spent: Number(row.total_spent) || 0,
      preferences: (row.preferences as Record<string, unknown>) ?? {},
      ...cls,
    };
  });

  const summary = computeCrmSummary(customers, now);
  const blueprint = getCategoryBlueprint(primaryBusiness.category_slug);

  return (
    <DashboardShell
      role="business_owner"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={primaryBusiness.category_name ?? "Vendor Workspace"}
      title={`${primaryBusiness.name} — Customer CRM`}
      subtitle="Register customers with consent, lookup by mobile, and segment returning vs. inactive visitors"
      navItems={blueprint.defaultNav}
    >
      <CustomersPanel
        initialCustomers={customers}
        initialSummary={summary}
        canEditDetails={true}
        migrationMissing={Boolean(error)}
      />
    </DashboardShell>
  );
}
