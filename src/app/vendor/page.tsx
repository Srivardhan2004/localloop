import { DashboardShell } from "@/components/layout/dashboard-shell";
import { CategoryWorkspace } from "@/components/vendor/category-workspace";
import { OwnerBusinessesBar } from "@/components/vendor/owner-businesses-bar";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/rbac";
import { isAuthorizedSuperAdminIdentity } from "@/lib/auth/super-admin";
import { getCategoryBlueprint } from "@/lib/business/categories";
import { computeCrmSummary } from "@/lib/crm/segmentation";
import { computeGymAnalytics } from "@/lib/gym/metrics";
import { getOwnerQuotaContext } from "@/lib/billing/owner-quota";
import { computeMembershipCountdown } from "@/lib/billing/subscriptions";
import {
  fetchBusinessInventorySnapshot,
  getInventoryActorContext,
} from "@/lib/inventory/access";
import { computeSalesProfitSummary } from "@/lib/sales/billing";
import { computeServiceAnalytics } from "@/lib/services/metrics";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function VendorDashboardPage() {
  const user = await requireRole("business_owner");
  const isSuperAdmin = isAuthorizedSuperAdminIdentity(user.email, user.phoneE164);
  const primaryBusiness = user.ownedBusinesses[0] ?? null;

  if (!primaryBusiness) {
    return (
      <DashboardShell
        role="business_owner"
        userName={user.fullName}
        userEmail={user.email}
        portalLabel="Vendor Workspace"
        title="Business Owner Dashboard"
        subtitle="Manage your business operations, staff, and customer loyalty"
        navItems={[{ label: "Overview", href: "/vendor" }]}
      >
        <Card>
          <CardContent className="pt-6 pb-6 text-sm text-slate-600">
            No business profile is linked to this owner account yet.
          </CardContent>
        </Card>
      </DashboardShell>
    );
  }

  const supabase = await createClient();
  const [
    { count: branchCount },
    { count: employeeCount },
    salesRes,
    refundsRes,
    crmRes,
    vehiclesCountRes,
    apptsRes,
    svcRecordsRes,
    gymMemRes,
    gymAttRes,
    ownerQuotaCtx,
    categoriesRes,
  ] = await Promise.all([
    supabase
      .from("business_branches")
      .select("id", { count: "exact" })
      .eq("business_id", primaryBusiness.id)
      .eq("is_active", true),
    supabase
      .from("business_employees")
      .select("id", { count: "exact" })
      .eq("business_id", primaryBusiness.id)
      .eq("status", "active"),
    supabase
      .from("sales")
      .select("total_amount, discount_amount, cogs_amount, payment_status, sold_at")
      .eq("business_id", primaryBusiness.id),
    supabase
      .from("refunds")
      .select("amount, refunded_at")
      .eq("business_id", primaryBusiness.id),
    supabase
      .from("customer_business_links")
      .select("total_visits, total_spent, last_visit_at, first_visit_at, marketing_consent")
      .eq("business_id", primaryBusiness.id),
    supabase
      .from("vehicles")
      .select("id", { count: "exact" })
      .eq("business_id", primaryBusiness.id),
    supabase
      .from("appointments")
      .select("scheduled_at, status")
      .eq("business_id", primaryBusiness.id),
    supabase
      .from("service_records")
      .select("staff_name, service_price, consumable_cost, feedback_rating, performed_at")
      .eq("business_id", primaryBusiness.id),
    supabase
      .from("gym_memberships")
      .select("end_date, status, amount_paid")
      .eq("business_id", primaryBusiness.id),
    supabase
      .from("attendance")
      .select("checkin_date")
      .eq("business_id", primaryBusiness.id),
    getOwnerQuotaContext(user.userId, isSuperAdmin),
    supabase
      .from("business_categories")
      .select("slug, name")
      .eq("is_active", true)
      .order("name", { ascending: true }),
  ]);

  const blueprint = getCategoryBlueprint(primaryBusiness.category_slug);
  const access = await getInventoryActorContext();
  const snapshot = access.ok
    ? await fetchBusinessInventorySnapshot(access.actor)
    : null;

  const salesSummary = salesRes.error
    ? null
    : computeSalesProfitSummary({
        sales: (salesRes.data ?? []).map((s) => ({
          total_amount: Number(s.total_amount) || 0,
          discount_amount: Number(s.discount_amount) || 0,
          cogs_amount: Number(s.cogs_amount) || 0,
          payment_status: s.payment_status,
          sold_at: s.sold_at,
        })),
        refunds: (refundsRes.data ?? []).map((r) => ({
          amount: Number(r.amount) || 0,
          refunded_at: r.refunded_at,
        })),
        operatingExpensesTotal: 0,
        damagedStockLoss: 0,
        expiredStockLoss: 0,
      });

  const crmSummary = crmRes.error
    ? null
    : computeCrmSummary(
        (crmRes.data ?? []).map((c) => ({
          total_visits: c.total_visits,
          total_spent: Number(c.total_spent) || 0,
          last_visit_at: c.last_visit_at,
          first_visit_at: c.first_visit_at,
          marketing_consent: c.marketing_consent,
        }))
      );

  const serviceAnalytics = svcRecordsRes.error
    ? null
    : computeServiceAnalytics({
        records: (svcRecordsRes.data ?? []).map((r) => ({
          staff_name: r.staff_name,
          service_price: Number(r.service_price) || 0,
          consumable_cost: Number(r.consumable_cost) || 0,
          feedback_rating: r.feedback_rating,
          performed_at: r.performed_at,
        })),
        appointments: (apptsRes.data ?? []).map((a) => ({
          scheduled_at: a.scheduled_at,
          status: a.status,
        })),
        consumables: [],
      });

  const membershipCountdown = computeMembershipCountdown({
    subscriptions: ownerQuotaCtx.subscriptions,
    pilotMode: primaryBusiness.pilot_mode,
  });

  return (
    <DashboardShell
      role="business_owner"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={primaryBusiness.category_name ?? "Vendor Workspace"}
      title={primaryBusiness.name}
      subtitle={`${primaryBusiness.category_name ?? "Local Business"} · ${primaryBusiness.city ?? "India"}`}
      navItems={blueprint.defaultNav}
    >
      <div className="mb-6">
        <OwnerBusinessesBar
          businesses={user.ownedBusinesses}
          activeBusinessId={primaryBusiness.id}
          quota={ownerQuotaCtx.quota}
          isSuperAdmin={isSuperAdmin}
          categories={categoriesRes.data ?? []}
        />
      </div>
      <CategoryWorkspace
        business={primaryBusiness}
        membershipCountdown={membershipCountdown}
        branchCount={branchCount ?? primaryBusiness.branch_count}
        employeeCount={employeeCount ?? 0}
        inventoryMetrics={snapshot?.metrics ?? null}
        salesSummary={salesSummary}
        customerStats={
          crmSummary
            ? {
                total: crmSummary.totalCustomers,
                returning: crmSummary.returningCustomers,
              }
            : null
        }
        serviceStats={
          serviceAnalytics
            ? {
                vehiclesCount: vehiclesCountRes.count ?? 0,
                appointmentsToday: serviceAnalytics.appointmentsToday,
                servicesCompleted: serviceAnalytics.totalServicesCompleted,
              }
            : null
        }
        gymStats={
          gymMemRes.error
            ? null
            : computeGymAnalytics({
                memberships: (gymMemRes.data ?? []).map((m) => ({
                  end_date: m.end_date,
                  status: m.status,
                  amount_paid: Number(m.amount_paid) || 0,
                })),
                attendanceDates: (gymAttRes.data ?? []).map(
                  (a) => a.checkin_date
                ),
              })
        }
      />
    </DashboardShell>
  );
}
