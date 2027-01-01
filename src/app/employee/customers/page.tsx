import Link from "next/link";
import { Lock } from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import {
  CustomersPanel,
  type CrmCustomerRow,
} from "@/components/crm/customers-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/rbac";
import { getPermittedEmployeeTiles } from "@/lib/business/categories";
import {
  classifyCustomerSegments,
  computeCrmSummary,
} from "@/lib/crm/segmentation";
import { createAdminClient } from "@/lib/supabase/admin";

export const instant = false;

export default async function EmployeeCustomersPage() {
  const user = await requireRole("business_employee");
  const assignment = user.employeeAssignments[0] ?? null;

  const permittedTiles = assignment
    ? getPermittedEmployeeTiles(assignment.permissions, assignment.category_slug)
    : [];

  const navItems = [
    { label: "Overview", href: "/employee" },
    ...permittedTiles.map((t) => ({
      label: t.title,
      href: t.href ?? "/employee",
      phaseNote: t.phaseNote,
    })),
  ];

  if (
    !assignment ||
    assignment.status !== "active" ||
    !assignment.permissions?.can_register_customers
  ) {
    return (
      <DashboardShell
        role="business_employee"
        userName={user.fullName}
        userEmail={user.email}
        portalLabel="Staff Portal"
        title="Customer Registration Restricted"
        subtitle="Permission check"
        navItems={navItems}
      >
        <Card>
          <CardContent className="flex items-center justify-between gap-4 pt-6 pb-6 text-sm">
            <div className="flex items-center gap-2.5">
              <Lock className="h-5 w-5 text-rose-600" />
              <span>
                You do not have the <code>can_register_customers</code>{" "}
                permission enabled for this business.
              </span>
            </div>
            <Link href="/employee">
              <Button variant="outline" size="sm">
                Back to overview
              </Button>
            </Link>
          </CardContent>
        </Card>
      </DashboardShell>
    );
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("customer_business_links")
    .select(
      "id, phone_e164, full_name, email, birthday, total_visits, total_spent, first_visit_at, last_visit_at, preferences, marketing_consent, whatsapp_consent, sms_consent, email_consent"
    )
    .eq("business_id", assignment.business_id)
    .order("last_visit_at", { ascending: false, nullsFirst: false })
    .limit(50);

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

  return (
    <DashboardShell
      role="business_employee"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={assignment.category_name ?? "Staff Portal"}
      title={`${assignment.business_name} · Customer Lookup`}
      subtitle="Look up customers by phone number and register new customers with consent"
      navItems={navItems}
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
