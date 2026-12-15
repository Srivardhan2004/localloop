import type { GroundedBusinessContext } from "@/lib/ai/assistant";
import { classifyCustomerSegments } from "@/lib/crm/segmentation";
import { getExpiryBucket, getTodayIsoDate } from "@/lib/inventory/metrics";
import { createAdminClient } from "@/lib/supabase/admin";

export async function loadGroundedBusinessContext(params: {
  businessId: string;
  businessName: string;
  categorySlug: string | null;
}): Promise<GroundedBusinessContext> {
  const admin = createAdminClient();
  const now = new Date();
  const todayIso = getTodayIsoDate();
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  const monthStartIso = `${now.getUTCFullYear()}-${String(
    now.getUTCMonth() + 1
  ).padStart(2, "0")}-01T00:00:00Z`;
  const monthStartDate = monthStartIso.slice(0, 10);
  const thirtyDaysAgoIso = new Date(
    now.getTime() - 30 * 24 * 60 * 60 * 1000
  ).toISOString();

  const [
    productsRes,
    batchesRes,
    salesRes,
    saleItemsRes,
    expensesRes,
    purchasesRes,
    crmRes,
    servicesRes,
    couponsRes,
  ] = await Promise.all([
    admin
      .from("products")
      .select("id, name, low_stock_threshold, is_active")
      .eq("business_id", params.businessId)
      .eq("is_active", true),
    admin
      .from("product_batches")
      .select("product_id, expiry_date, qty_available, is_blocked")
      .eq("business_id", params.businessId)
      .gt("qty_available", 0),
    admin
      .from("sales")
      .select("id, total_amount, cogs_amount, payment_status, sold_at")
      .eq("business_id", params.businessId)
      .gte("sold_at", thirtyDaysAgoIso),
    admin
      .from("sale_items")
      .select("product_id, item_name, quantity, line_total, created_at")
      .eq("business_id", params.businessId)
      .gte("created_at", thirtyDaysAgoIso),
    admin
      .from("expenses")
      .select("title, amount, expense_date, expense_categories(name)")
      .eq("business_id", params.businessId)
      .gte("expense_date", monthStartDate),
    admin
      .from("purchases")
      .select("total_amount, invoice_date")
      .eq("business_id", params.businessId)
      .gte("invoice_date", monthStartDate),
    admin
      .from("customer_business_links")
      .select(
        "total_visits, total_spent, last_visit_at, first_visit_at, marketing_consent"
      )
      .eq("business_id", params.businessId),
    admin
      .from("service_records")
      .select("service_name, service_price")
      .eq("business_id", params.businessId)
      .gte("performed_at", thirtyDaysAgoIso),
    admin
      .from("coupons")
      .select("code, title, times_redeemed")
      .eq("business_id", params.businessId)
      .order("times_redeemed", { ascending: false })
      .limit(5),
  ]);

  const prodNameMap = new Map<string, string>();
  const prodThresholdMap = new Map<string, number>();
  for (const p of productsRes.data ?? []) {
    prodNameMap.set(p.id, p.name);
    prodThresholdMap.set(p.id, Number(p.low_stock_threshold) || 5);
  }

  const expiringSoonItems: GroundedBusinessContext["expiringSoonItems"] = [];
  let expiredBatchCount = 0;
  const qtyByProduct = new Map<string, number>();

  for (const b of batchesRes.data ?? []) {
    const qty = Number(b.qty_available) || 0;
    const bucket = getExpiryBucket(b.expiry_date, todayIso);
    if (bucket === "expired") {
      expiredBatchCount += 1;
    } else {
      qtyByProduct.set(b.product_id, (qtyByProduct.get(b.product_id) ?? 0) + qty);
      if (
        b.expiry_date &&
        (bucket === "expiring_3d" ||
          bucket === "expiring_7d" ||
          bucket === "expiring_15d" ||
          bucket === "expiring_30d")
      ) {
        const expMs = Date.parse(`${b.expiry_date}T00:00:00Z`);
        const daysLeft = Math.max(
          0,
          Math.floor((expMs - todayMs) / (1000 * 60 * 60 * 24))
        );
        expiringSoonItems.push({
          productName: prodNameMap.get(b.product_id) ?? "Product",
          expiryDate: b.expiry_date,
          qtyAvailable: qty,
          daysLeft,
        });
      }
    }
  }
  expiringSoonItems.sort((a, b) => a.daysLeft - b.daysLeft);

  const lowStockItems: GroundedBusinessContext["lowStockItems"] = [];
  for (const p of productsRes.data ?? []) {
    const avail = qtyByProduct.get(p.id) ?? 0;
    const threshold = prodThresholdMap.get(p.id) ?? 5;
    if (avail <= threshold) {
      lowStockItems.push({
        productName: p.name,
        qtyAvailable: avail,
        threshold,
      });
    }
  }

  const soldProductIds30d = new Set<string>();
  const topProdAgg = new Map<string, { name: string; revenue: number; qty: number }>();
  for (const item of saleItemsRes.data ?? []) {
    if (item.product_id) soldProductIds30d.add(item.product_id);
    const prev = topProdAgg.get(item.item_name) ?? {
      name: item.item_name,
      revenue: 0,
      qty: 0,
    };
    prev.revenue += Number(item.line_total) || 0;
    prev.qty += Number(item.quantity) || 0;
    topProdAgg.set(item.item_name, prev);
  }

  const slowMovingItems: GroundedBusinessContext["slowMovingItems"] = [];
  for (const p of productsRes.data ?? []) {
    const avail = qtyByProduct.get(p.id) ?? 0;
    if (avail > 0 && !soldProductIds30d.has(p.id)) {
      slowMovingItems.push({ productName: p.name, qtyAvailable: avail });
    }
  }

  let monthlySalesRevenue = 0;
  let monthlyCogs = 0;
  for (const s of salesRes.data ?? []) {
    if (s.payment_status === "refunded") continue;
    if (s.sold_at >= monthStartIso) {
      monthlySalesRevenue += Number(s.total_amount) || 0;
      monthlyCogs += Number(s.cogs_amount) || 0;
    }
  }

  let monthlyExpensesTotal = 0;
  const expByCat = new Map<string, number>();
  for (const e of expensesRes.data ?? []) {
    const amt = Number(e.amount) || 0;
    monthlyExpensesTotal += amt;
    const catObj = Array.isArray(e.expense_categories)
      ? e.expense_categories[0]
      : e.expense_categories;
    const catName = catObj?.name ?? e.title ?? "Other";
    expByCat.set(catName, (expByCat.get(catName) ?? 0) + amt);
  }

  const monthlyPurchasesInvestment = (purchasesRes.data ?? []).reduce(
    (sum, p) => sum + (Number(p.total_amount) || 0),
    0
  );

  let returningCustomers = 0;
  let inactiveCustomersTotal = 0;
  let inactiveCustomersOptedIn = 0;
  for (const c of crmRes.data ?? []) {
    const cls = classifyCustomerSegments(
      {
        total_visits: c.total_visits,
        total_spent: Number(c.total_spent) || 0,
        last_visit_at: c.last_visit_at,
        first_visit_at: c.first_visit_at,
        marketing_consent: c.marketing_consent,
      },
      now
    );
    if (cls.segments.includes("returning")) returningCustomers += 1;
    if (cls.segments.includes("inactive")) {
      inactiveCustomersTotal += 1;
      if (c.marketing_consent) inactiveCustomersOptedIn += 1;
    }
  }

  const svcAgg = new Map<string, { name: string; revenue: number; count: number }>();
  for (const r of servicesRes.error ? [] : servicesRes.data ?? []) {
    const prev = svcAgg.get(r.service_name) ?? {
      name: r.service_name,
      revenue: 0,
      count: 0,
    };
    prev.revenue += Number(r.service_price) || 0;
    prev.count += 1;
    svcAgg.set(r.service_name, prev);
  }

  const monthlyGrossProfit =
    Math.round((monthlySalesRevenue - monthlyCogs) * 100) / 100;
  const monthlyNetProfitEstimate =
    Math.round((monthlyGrossProfit - monthlyExpensesTotal) * 100) / 100;

  return {
    businessName: params.businessName,
    categorySlug: params.categorySlug,
    expiringSoonItems,
    expiredBatchCount,
    lowStockItems,
    slowMovingItems,
    totalCustomers: (crmRes.data ?? []).length,
    returningCustomers,
    inactiveCustomersTotal,
    inactiveCustomersOptedIn,
    monthlySalesRevenue: Math.round(monthlySalesRevenue * 100) / 100,
    monthlyCogs: Math.round(monthlyCogs * 100) / 100,
    monthlyGrossProfit,
    monthlyExpensesTotal: Math.round(monthlyExpensesTotal * 100) / 100,
    monthlyNetProfitEstimate,
    monthlyPurchasesInvestment:
      Math.round(monthlyPurchasesInvestment * 100) / 100,
    topExpensesByCategory: Array.from(expByCat.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount),
    topProductsByRevenue: Array.from(topProdAgg.values()).sort(
      (a, b) => b.revenue - a.revenue
    ),
    topServicesByRevenue: Array.from(svcAgg.values()).sort(
      (a, b) => b.revenue - a.revenue
    ),
    topCouponsByUsage: (couponsRes.data ?? []).map((c) => ({
      code: c.code,
      title: c.title,
      usedCount: Number(c.times_redeemed) || 0,
    })),
  };
}
