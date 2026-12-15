import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { computePlatformAnalytics } from "@/lib/admin/analytics";
import { SUPER_ADMIN_NAV } from "@/lib/admin/nav";
import { computePlatformSubscriptionMetrics } from "@/lib/billing/subscriptions";
import { requireRole } from "@/lib/auth/rbac";
import { createAdminClient } from "@/lib/supabase/admin";

export const instant = false;

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export default async function SuperAdminAnalyticsPage() {
  const user = await requireRole("super_admin");
  const admin = createAdminClient();

  const [
    bizRes,
    salesRes,
    custCountRes,
    linksRes,
    progCountRes,
    cardsCountRes,
    campCountRes,
    subsRes,
  ] = await Promise.all([
    admin
      .from("businesses")
      .select(
        "id, approval_status, is_active, pilot_mode, business_categories(name)"
      ),
    admin.from("sales").select("business_id, total_amount, status"),
    admin.from("customers").select("id", { count: "exact", head: true }),
    admin.from("customer_business_links").select("phone_e164, last_visit_at"),
    admin
      .from("loyalty_programs")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    admin.from("loyalty_cards").select("id", { count: "exact", head: true }),
    admin
      .from("marketing_campaigns")
      .select("id", { count: "exact", head: true }),
    admin.from("subscriptions").select("status, amount_inr, billing_cycle"),
  ]);

  const businesses = (bizRes.data ?? []).map((b) => {
    const cat = Array.isArray(b.business_categories)
      ? b.business_categories[0]
      : b.business_categories;
    return {
      id: b.id,
      category_name: cat?.name ?? "Uncategorized",
      approval_status: b.approval_status,
      is_active: b.is_active,
      pilot_mode: b.pilot_mode,
    };
  });

  const subMetrics = subsRes.error
    ? null
    : computePlatformSubscriptionMetrics({
        subscriptions: (subsRes.data ?? []).map((s) => ({
          status: s.status,
          amount_inr: Number(s.amount_inr) || 0,
          billing_cycle: s.billing_cycle,
        })),
        invoices: [],
      });

  const analytics = computePlatformAnalytics({
    businesses,
    sales: (salesRes.error ? [] : salesRes.data ?? []).map((s) => ({
      business_id: s.business_id,
      total_amount: Number(s.total_amount) || 0,
      status: s.status,
    })),
    registeredCustomerCount: custCountRes.count ?? 0,
    customerLinks: linksRes.error ? [] : linksRes.data ?? [],
    activeLoyaltyPrograms: progCountRes.error ? 0 : progCountRes.count ?? 0,
    totalLoyaltyCards: cardsCountRes.error ? 0 : cardsCountRes.count ?? 0,
    campaignsSent: campCountRes.error ? 0 : campCountRes.count ?? 0,
    subscriptionMrr: subMetrics?.monthlyRecurringRevenueInr ?? 0,
  });

  return (
    <DashboardShell
      role="super_admin"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel="Super Admin Console"
      title="Platform Analytics & Financials"
      subtitle="Platform adoption metrics, business sales volume, and pilot monetization separation"
      navItems={SUPER_ADMIN_NAV}
    >
      <div className="space-y-6">
        {/* Top Metrics */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase text-slate-500">
                Platform Subscription MRR
              </p>
              <p className="mt-1 text-2xl font-bold text-indigo-600">
                {formatInr(analytics.platformSubscriptionMrr)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Free Pilot Active ({analytics.pilotBusinesses} pilot shops)
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase text-slate-500">
                Vendor Sales GMV Processed
              </p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">
                {formatInr(analytics.businessGmvProcessed)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Across {analytics.totalTransactions} bills (vendor revenue, not
                platform revenue)
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase text-slate-500">
                Customer Reach & Engagement
              </p>
              <p className="mt-1 text-2xl font-bold">
                {analytics.totalRegisteredCustomers}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {analytics.activeCustomers30d} active in last 30d ·{" "}
                {analytics.totalLoyaltyCards} loyalty cards
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase text-slate-500">
                Loyalty & Campaigns
              </p>
              <p className="mt-1 text-2xl font-bold">
                {analytics.activeLoyaltyPrograms} programs
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {analytics.campaignsSent} marketing campaigns sent
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Category Breakdown */}
        <Card>
          <CardHeader>
            <h2 className="font-semibold">
              Business Adoption & GMV by Category
            </h2>
          </CardHeader>
          <CardContent className="space-y-2">
            {analytics.categoryBreakdown.length === 0 ? (
              <p className="text-sm text-slate-500">
                No businesses registered yet.
              </p>
            ) : (
              analytics.categoryBreakdown.map((cat) => (
                <div
                  key={cat.categoryName}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800"
                >
                  <div>
                    <p className="font-semibold">{cat.categoryName}</p>
                    <p className="text-xs text-slate-500">
                      {cat.businessCount} registered · {cat.approvedCount}{" "}
                      approved
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold">{formatInr(cat.gmvProcessed)}</p>
                    <p className="text-[11px] text-slate-500">
                      Processed business sales
                    </p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Future Subscription Plans Preview */}
        <Card id="subscriptions">
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold">
                Future Monetization Plans (Pilot Mode Active)
              </h2>
              <p className="text-xs text-slate-500">
                No business is charged during the initial pilot. Automated
                Razorpay billing activates in Phase 13.
              </p>
            </div>
            <Badge variant="info">Pilot Free Mode</Badge>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-3">
            {[
              {
                name: "STARTER",
                price: "₹299/month",
                note: "Small shops · Core inventory, billing & loyalty",
              },
              {
                name: "GROWTH",
                price: "₹499/month",
                note: "Grocery / Salon / Car Wash · Expiry, CRM & campaigns",
              },
              {
                name: "PREMIUM",
                price: "₹999/month",
                note: "Multi-branch & Gyms · Full modules & AI Assistant",
              },
            ].map((plan) => (
              <div
                key={plan.name}
                className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"
              >
                <p className="text-xs font-bold uppercase text-indigo-600">
                  {plan.name}
                </p>
                <p className="mt-1 text-xl font-bold">{plan.price}</p>
                <p className="mt-1 text-xs text-slate-500">{plan.note}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
