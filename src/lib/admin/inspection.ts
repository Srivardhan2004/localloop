export interface BusinessStaffStatInput {
  id: string;
  userId: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  roleTitle: string;
  status: string;
  branchName: string | null;
}

export interface BusinessStaffPerformance extends BusinessStaffStatInput {
  billsCount: number;
  revenueTotal: number;
  upiTotal: number;
  cashTotal: number;
}

export interface BusinessFinancialInspection {
  stockCostValue: number;
  stockSellingValue: number;
  stockUnitsAvailable: number;
  damagedLossValue: number;
  totalPurchasesCost: number;
  totalPurchasesPaid: number;
  supplierPayables: number;
  operatingExpensesTotal: number;
  grossSalesRevenue: number;
  refundsTotal: number;
  netSalesRevenue: number;
  cogsTotal: number;
  grossProfit: number;
  estimatedNetProfit: number;
  estimatedNetWorth: number;
  billsCount: number;
}

export function computeBusinessInspectionMetrics(params: {
  batches: ReadonlyArray<{
    qty_available: number;
    qty_damaged: number;
    purchase_cost: number;
    selling_price: number;
  }>;
  purchases: ReadonlyArray<{ total_amount: number; paid_amount: number }>;
  suppliersOutstanding: number;
  expensesTotal: number;
  sales: ReadonlyArray<{
    total_amount: number;
    cogs_amount: number;
    payment_status: string;
  }>;
  refundsTotal: number;
}): BusinessFinancialInspection {
  let stockCostValue = 0;
  let stockSellingValue = 0;
  let stockUnitsAvailable = 0;
  let damagedLossValue = 0;

  for (const b of params.batches) {
    const qty = Number(b.qty_available) || 0;
    const dmg = Number(b.qty_damaged) || 0;
    const cost = Number(b.purchase_cost) || 0;
    const sell = Number(b.selling_price) || 0;
    stockUnitsAvailable += qty;
    stockCostValue += qty * cost;
    stockSellingValue += qty * sell;
    damagedLossValue += dmg * cost;
  }

  let totalPurchasesCost = 0;
  let totalPurchasesPaid = 0;
  for (const p of params.purchases) {
    totalPurchasesCost += Number(p.total_amount) || 0;
    totalPurchasesPaid += Number(p.paid_amount) || 0;
  }

  let grossSalesRevenue = 0;
  let cogsTotal = 0;
  let billsCount = 0;
  for (const s of params.sales) {
    if (s.payment_status === "refunded") continue;
    billsCount += 1;
    grossSalesRevenue += Number(s.total_amount) || 0;
    cogsTotal += Number(s.cogs_amount) || 0;
  }

  const netSalesRevenue = Math.max(0, grossSalesRevenue - params.refundsTotal);
  const grossProfit = netSalesRevenue - cogsTotal;
  const estimatedNetProfit =
    grossProfit - params.expensesTotal - damagedLossValue;
  const estimatedNetWorth =
    stockCostValue + netSalesRevenue - params.expensesTotal - params.suppliersOutstanding;

  const r = (n: number) => Math.round(n * 100) / 100;

  return {
    stockCostValue: r(stockCostValue),
    stockSellingValue: r(stockSellingValue),
    stockUnitsAvailable: r(stockUnitsAvailable),
    damagedLossValue: r(damagedLossValue),
    totalPurchasesCost: r(totalPurchasesCost),
    totalPurchasesPaid: r(totalPurchasesPaid),
    supplierPayables: r(params.suppliersOutstanding),
    operatingExpensesTotal: r(params.expensesTotal),
    grossSalesRevenue: r(grossSalesRevenue),
    refundsTotal: r(params.refundsTotal),
    netSalesRevenue: r(netSalesRevenue),
    cogsTotal: r(cogsTotal),
    grossProfit: r(grossProfit),
    estimatedNetProfit: r(estimatedNetProfit),
    estimatedNetWorth: r(estimatedNetWorth),
    billsCount,
  };
}

export function computeStaffSalesPerformance(params: {
  staff: readonly BusinessStaffStatInput[];
  sales: ReadonlyArray<{
    cashier_user_id: string | null;
    total_amount: number;
    payment_method: string;
    payment_status: string;
  }>;
}): BusinessStaffPerformance[] {
  const map = new Map<
    string,
    { billsCount: number; revenueTotal: number; upiTotal: number; cashTotal: number }
  >();

  for (const s of params.sales) {
    if (s.payment_status === "refunded" || !s.cashier_user_id) continue;
    const prev = map.get(s.cashier_user_id) ?? {
      billsCount: 0,
      revenueTotal: 0,
      upiTotal: 0,
      cashTotal: 0,
    };
    const amt = Number(s.total_amount) || 0;
    prev.billsCount += 1;
    prev.revenueTotal += amt;
    if (s.payment_method === "upi") prev.upiTotal += amt;
    if (s.payment_method === "cash") prev.cashTotal += amt;
    map.set(s.cashier_user_id, prev);
  }

  return params.staff
    .map((member) => {
      const agg = map.get(member.userId) ?? {
        billsCount: 0,
        revenueTotal: 0,
        upiTotal: 0,
        cashTotal: 0,
      };
      return {
        ...member,
        billsCount: agg.billsCount,
        revenueTotal: Math.round(agg.revenueTotal * 100) / 100,
        upiTotal: Math.round(agg.upiTotal * 100) / 100,
        cashTotal: Math.round(agg.cashTotal * 100) / 100,
      };
    })
    .sort((a, b) => b.revenueTotal - a.revenueTotal);
}
