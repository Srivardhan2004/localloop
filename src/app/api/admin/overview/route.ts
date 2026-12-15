import { NextResponse } from "next/server";
import { computePlatformAnalytics } from "@/lib/admin/analytics";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { computePlatformSubscriptionMetrics } from "@/lib/billing/subscriptions";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "super_admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const businessId = searchParams.get("businessId")?.trim();
  const admin = createAdminClient();

  if (businessId) {
    const [
      { data: business },
      { count: productsCount },
      { data: salesRows },
      { count: customerLinksCount },
      { count: loyaltyCardsCount },
      { data: auditRows },
    ] = await Promise.all([
      admin
        .from("businesses")
        .select(
          "id, name, city, approval_status, is_active, pilot_mode, branch_count, created_at, business_categories(name), user_profiles!businesses_owner_id_fkey(full_name, email)"
        )
        .eq("id", businessId)
        .maybeSingle(),
      admin
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("business_id", businessId),
      admin
        .from("sales")
        .select("id, total_amount, status")
        .eq("business_id", businessId),
      admin
        .from("customer_business_links")
        .select("id", { count: "exact", head: true })
        .eq("business_id", businessId),
      admin
        .from("loyalty_cards")
        .select("id", { count: "exact", head: true })
        .eq("business_id", businessId),
      admin
        .from("audit_logs")
        .select("id, action, metadata, created_at")
        .eq("business_id", businessId)
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    if (!business) {
      return NextResponse.json({ error: "Business not found." }, { status: 404 });
    }

    const activeSales = (salesRows ?? []).filter(
      (s) => s.status !== "void" && s.status !== "refunded"
    );
    const gmvProcessed = activeSales.reduce(
      (sum, s) => sum + (Number(s.total_amount) || 0),
      0
    );

    return NextResponse.json({
      business,
      snapshot: {
        productsCount: productsCount ?? 0,
        salesCount: activeSales.length,
        gmvProcessed: Math.round(gmvProcessed * 100) / 100,
        customerLinksCount: customerLinksCount ?? 0,
        loyaltyCardsCount: loyaltyCardsCount ?? 0,
        recentAuditLogs: auditRows ?? [],
      },
    });
  }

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

  return NextResponse.json({ analytics });
}
