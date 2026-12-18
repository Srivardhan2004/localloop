import { NextResponse } from "next/server";
import { computePlatformAnalytics } from "@/lib/admin/analytics";
import {
  computeBusinessInspectionMetrics,
  computeStaffSalesPerformance,
} from "@/lib/admin/inspection";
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
      { data: productRows },
      { data: batchRows },
      { data: purchaseRows },
      { data: supplierRows },
      { data: expenseRows },
      { data: salesRows },
      { data: paymentRows },
      { data: refundRows },
      { data: employeeRows },
      { data: customerLinksRows },
      { count: loyaltyCardsCount },
      { data: subRows },
      { data: auditRows },
    ] = await Promise.all([
      admin
        .from("businesses")
        .select(
          "id, name, city, address, phone_e164, email, approval_status, is_active, pilot_mode, branch_count, created_at, business_categories(name, slug), user_profiles!businesses_owner_id_fkey(id, full_name, email, phone_e164)"
        )
        .eq("id", businessId)
        .maybeSingle(),
      admin
        .from("products")
        .select("id, name, sku, unit, low_stock_threshold, is_active")
        .eq("business_id", businessId)
        .order("name", { ascending: true })
        .limit(100),
      admin
        .from("product_batches")
        .select(
          "product_id, batch_number, expiry_date, purchase_cost, selling_price, qty_available, qty_damaged, is_blocked"
        )
        .eq("business_id", businessId),
      admin
        .from("purchases")
        .select("id, invoice_number, total_amount, paid_amount, purchase_date")
        .eq("business_id", businessId)
        .order("purchase_date", { ascending: false })
        .limit(50),
      admin
        .from("suppliers")
        .select("id, name, outstanding_balance, is_active")
        .eq("business_id", businessId),
      admin
        .from("expenses")
        .select("id, title, amount, expense_date, payment_method")
        .eq("business_id", businessId)
        .order("expense_date", { ascending: false })
        .limit(50),
      admin
        .from("sales")
        .select(
          "id, bill_number, customer_name, customer_phone_e164, total_amount, cogs_amount, payment_method, payment_status, cashier_user_id, sold_at"
        )
        .eq("business_id", businessId)
        .order("sold_at", { ascending: false })
        .limit(100),
      admin
        .from("payments")
        .select("id, sale_id, amount, payment_method, reference_no, paid_at")
        .eq("business_id", businessId)
        .order("paid_at", { ascending: false })
        .limit(50),
      admin
        .from("refunds")
        .select("id, amount, refunded_at")
        .eq("business_id", businessId),
      admin
        .from("business_employees")
        .select(
          "id, user_id, role_title, status, user_profiles!business_employees_user_id_fkey(full_name, email, phone_e164), business_branches(name)"
        )
        .eq("business_id", businessId),
      admin
        .from("customer_business_links")
        .select(
          "id, customer_user_id, full_name, phone_e164, email, total_visits, total_spent, last_visit_at, marketing_consent"
        )
        .eq("business_id", businessId)
        .order("total_spent", { ascending: false })
        .limit(100),
      admin
        .from("loyalty_cards")
        .select("id", { count: "exact", head: true })
        .eq("business_id", businessId),
      admin
        .from("subscriptions")
        .select("id, plan_name, plan_code, amount_inr, status, billing_cycle, starts_at, ends_at")
        .eq("business_id", businessId)
        .order("created_at", { ascending: false })
        .limit(5),
      admin
        .from("audit_logs")
        .select("id, action, metadata, created_at")
        .eq("business_id", businessId)
        .order("created_at", { ascending: false })
        .limit(15),
    ]);

    if (!business) {
      return NextResponse.json({ error: "Business not found." }, { status: 404 });
    }

    const financials = computeBusinessInspectionMetrics({
      batches: (batchRows ?? []).map((b) => ({
        qty_available: Number(b.qty_available) || 0,
        qty_damaged: Number(b.qty_damaged) || 0,
        purchase_cost: Number(b.purchase_cost) || 0,
        selling_price: Number(b.selling_price) || 0,
      })),
      purchases: (purchaseRows ?? []).map((p) => ({
        total_amount: Number(p.total_amount) || 0,
        paid_amount: Number(p.paid_amount) || 0,
      })),
      suppliersOutstanding: (supplierRows ?? []).reduce(
        (sum, sup) => sum + (Number(sup.outstanding_balance) || 0),
        0
      ),
      expensesTotal: (expenseRows ?? []).reduce(
        (sum, exp) => sum + (Number(exp.amount) || 0),
        0
      ),
      sales: (salesRows ?? []).map((s) => ({
        total_amount: Number(s.total_amount) || 0,
        cogs_amount: Number(s.cogs_amount) || 0,
        payment_status: s.payment_status,
      })),
      refundsTotal: (refundRows ?? []).reduce(
        (sum, rf) => sum + (Number(rf.amount) || 0),
        0
      ),
    });

    const staffInputs = (employeeRows ?? []).map((emp) => {
      const profile = Array.isArray(emp.user_profiles)
        ? emp.user_profiles[0]
        : emp.user_profiles;
      const branch = Array.isArray(emp.business_branches)
        ? emp.business_branches[0]
        : emp.business_branches;
      return {
        id: emp.id,
        userId: emp.user_id,
        fullName: profile?.full_name ?? "Staff Member",
        email: profile?.email ?? null,
        phone: profile?.phone_e164 ?? null,
        roleTitle: emp.role_title,
        status: emp.status,
        branchName: branch?.name ?? null,
      };
    });

    const staffPerformance = computeStaffSalesPerformance({
      staff: staffInputs,
      sales: (salesRows ?? []).map((s) => ({
        cashier_user_id: s.cashier_user_id ?? null,
        total_amount: Number(s.total_amount) || 0,
        payment_method: s.payment_method,
        payment_status: s.payment_status,
      })),
    });

    return NextResponse.json({
      business,
      snapshot: {
        productsCount: (productRows ?? []).length,
        salesCount: financials.billsCount,
        gmvProcessed: financials.grossSalesRevenue,
        customerLinksCount: (customerLinksRows ?? []).length,
        loyaltyCardsCount: loyaltyCardsCount ?? 0,
        recentAuditLogs: auditRows ?? [],
      },
      financials,
      staffPerformance,
      recentOrders: (salesRows ?? []).slice(0, 25),
      recentPayments: (paymentRows ?? []).slice(0, 25),
      products: productRows ?? [],
      customers: customerLinksRows ?? [],
      subscriptions: subRows ?? [],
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
    admin.from("sales").select("business_id, total_amount, payment_status"),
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
      status: s.payment_status,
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
