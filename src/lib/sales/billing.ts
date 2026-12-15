import {
  getExpiryBucket,
  getTodayIsoDate,
  sortBatchesFEFO,
} from "../inventory/metrics.ts";

export interface SellableBatchCandidate {
  id: string;
  expiry_date: string | null;
  purchase_cost: number;
  selling_price: number;
  clearance_price: number | null;
  clearance_approved: boolean;
  qty_available: number;
  is_blocked: boolean;
  created_at?: string;
}

export interface BatchAllocation {
  batchId: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Allocates requested quantity from non-expired, non-blocked batches in FEFO order.
 * Uses approved clearance_price when enabled on a non-expired batch.
 */
export function allocateFefoBatches(
  batches: readonly SellableBatchCandidate[],
  requestedQty: number,
  todayIso = getTodayIsoDate()
):
  | { ok: true; allocations: BatchAllocation[] }
  | { ok: false; error: string; availableQty: number } {
  const sellable = sortBatchesFEFO(
    batches.filter((b) => {
      if (b.is_blocked) return false;
      if ((Number(b.qty_available) || 0) <= 0) return false;
      if (getExpiryBucket(b.expiry_date, todayIso) === "expired") return false;
      return true;
    })
  );

  const totalAvailable = sellable.reduce(
    (sum, b) => sum + (Number(b.qty_available) || 0),
    0
  );

  if (requestedQty > totalAvailable + 0.0001) {
    return {
      ok: false,
      error: `Insufficient sellable stock (requested ${requestedQty}, available ${round2(totalAvailable)}).`,
      availableQty: round2(totalAvailable),
    };
  }

  let remaining = requestedQty;
  const allocations: BatchAllocation[] = [];

  for (const batch of sellable) {
    if (remaining <= 0) break;
    const avail = Number(batch.qty_available) || 0;
    const take = Math.min(remaining, avail);
    const effectivePrice =
      batch.clearance_approved && batch.clearance_price !== null
        ? Number(batch.clearance_price)
        : Number(batch.selling_price) || 0;

    allocations.push({
      batchId: batch.id,
      quantity: round2(take),
      unitPrice: round2(effectivePrice),
      unitCost: round2(Number(batch.purchase_cost) || 0),
    });

    remaining = round2(remaining - take);
  }

  return { ok: true, allocations };
}

export function computeSaleTotals(input: {
  lines: ReadonlyArray<{ quantity: number; unitPrice: number; unitCost: number }>;
  billDiscount: number;
  taxRatePercent: number;
}) {
  const subtotalAmount = round2(
    input.lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0)
  );
  const cogsAmount = round2(
    input.lines.reduce((sum, l) => sum + l.quantity * l.unitCost, 0)
  );
  const discountAmount = round2(
    Math.min(subtotalAmount, Math.max(0, input.billDiscount || 0))
  );
  const taxableBase = Math.max(0, round2(subtotalAmount - discountAmount));
  const taxAmount = round2((taxableBase * Math.max(0, input.taxRatePercent || 0)) / 100);
  const totalAmount = round2(taxableBase + taxAmount);

  return {
    subtotalAmount,
    discountAmount,
    taxAmount,
    totalAmount,
    cogsAmount,
  };
}

export interface SaleMetricRow {
  total_amount: number;
  discount_amount: number;
  cogs_amount: number;
  payment_status: "paid" | "partial_refund" | "refunded";
  sold_at: string;
}

export interface RefundMetricRow {
  amount: number;
  refunded_at: string;
}

export interface SalesProfitSummary {
  todaySales: number;
  monthlySales: number;
  yearlySales: number;
  grossSalesRevenue: number;
  refundsTotal: number;
  netSalesRevenue: number;
  discountsGiven: number;
  cogs: number;
  grossProfit: number;
  estimatedNetProfit: number;
  billCount: number;
}

export function computeSalesProfitSummary(input: {
  sales: readonly SaleMetricRow[];
  refunds: readonly RefundMetricRow[];
  operatingExpensesTotal: number;
  damagedStockLoss: number;
  expiredStockLoss: number;
  now?: Date;
}): SalesProfitSummary {
  const now = input.now ?? new Date();
  const todayPrefix = getTodayIsoDate(now);
  const monthPrefix = todayPrefix.slice(0, 7);
  const yearPrefix = todayPrefix.slice(0, 4);

  let todaySales = 0;
  let monthlySales = 0;
  let yearlySales = 0;
  let grossSalesRevenue = 0;
  let discountsGiven = 0;
  let cogs = 0;

  for (const s of input.sales) {
    const total = Number(s.total_amount) || 0;
    const discount = Number(s.discount_amount) || 0;
    const saleCogs = Number(s.cogs_amount) || 0;
    const datePart = s.sold_at.slice(0, 10);

    if (s.payment_status !== "refunded") {
      grossSalesRevenue += total;
      discountsGiven += discount;
      cogs += saleCogs;

      if (datePart === todayPrefix) todaySales += total;
      if (datePart.startsWith(monthPrefix)) monthlySales += total;
      if (datePart.startsWith(yearPrefix)) yearlySales += total;
    }
  }

  let refundsTotal = 0;
  for (const r of input.refunds) {
    refundsTotal += Number(r.amount) || 0;
  }

  const netSalesRevenue = round2(Math.max(0, grossSalesRevenue - refundsTotal));
  const grossProfit = round2(netSalesRevenue - cogs);
  const estimatedNetProfit = round2(
    grossProfit -
      (Number(input.operatingExpensesTotal) || 0) -
      (Number(input.damagedStockLoss) || 0) -
      (Number(input.expiredStockLoss) || 0)
  );

  return {
    todaySales: round2(todaySales),
    monthlySales: round2(monthlySales),
    yearlySales: round2(yearlySales),
    grossSalesRevenue: round2(grossSalesRevenue),
    refundsTotal: round2(refundsTotal),
    netSalesRevenue,
    discountsGiven: round2(discountsGiven),
    cogs: round2(cogs),
    grossProfit,
    estimatedNetProfit,
    billCount: input.sales.length,
  };
}
