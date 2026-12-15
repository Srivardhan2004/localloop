import { getExpiryBucket, getTodayIsoDate } from "../inventory/metrics.ts";

export const DEFAULT_EXPENSE_CATEGORIES = [
  "Rent",
  "Electricity",
  "Employee Salaries",
  "Transport & Delivery",
  "Consumables & Packaging",
  "Maintenance & Repairs",
  "Other Operating Expenses",
] as const;

export function computePurchasePaymentStatus(
  totalAmount: number,
  paidAmount: number
): "unpaid" | "partial" | "paid" {
  if (paidAmount <= 0) return "unpaid";
  if (paidAmount + 0.01 >= totalAmount) return "paid";
  return "partial";
}

export interface FinanceBatchInput {
  expiry_date: string | null;
  purchase_cost: number;
  qty_available: number;
  qty_damaged: number;
  is_blocked: boolean;
}

export interface FinancePurchaseInput {
  total_amount: number;
  paid_amount: number;
}

export interface FinanceSupplierInput {
  outstanding_balance: number;
}

export interface FinanceExpenseInput {
  amount: number;
  category_name: string | null;
}

export interface FinanceSummary {
  totalPurchaseInvoices: number;
  totalPaidOnInvoices: number;
  supplierOutstanding: number;
  currentInventoryAtCost: number;
  damagedStockLoss: number;
  expiredStockLoss: number;
  operatingExpensesTotal: number;
  expensesByCategory: Array<{ category: string; total: number }>;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeFinanceSummary(input: {
  batches: readonly FinanceBatchInput[];
  purchases: readonly FinancePurchaseInput[];
  suppliers: readonly FinanceSupplierInput[];
  expenses: readonly FinanceExpenseInput[];
  todayIso?: string;
}): FinanceSummary {
  const todayIso = input.todayIso ?? getTodayIsoDate();

  let currentInventoryAtCost = 0;
  let damagedStockLoss = 0;
  let expiredStockLoss = 0;

  for (const b of input.batches) {
    const cost = Number(b.purchase_cost) || 0;
    const avail = Number(b.qty_available) || 0;
    const damaged = Number(b.qty_damaged) || 0;

    damagedStockLoss += damaged * cost;

    const bucket = getExpiryBucket(b.expiry_date, todayIso);
    if (bucket === "expired" || b.is_blocked) {
      expiredStockLoss += avail * cost;
    } else {
      currentInventoryAtCost += avail * cost;
    }
  }

  let totalPurchaseInvoices = 0;
  let totalPaidOnInvoices = 0;
  for (const p of input.purchases) {
    totalPurchaseInvoices += Number(p.total_amount) || 0;
    totalPaidOnInvoices += Number(p.paid_amount) || 0;
  }

  let supplierOutstanding = 0;
  for (const s of input.suppliers) {
    supplierOutstanding += Number(s.outstanding_balance) || 0;
  }

  let operatingExpensesTotal = 0;
  const catTotals = new Map<string, number>();
  for (const e of input.expenses) {
    const amt = Number(e.amount) || 0;
    operatingExpensesTotal += amt;
    const cat = e.category_name?.trim() || "Uncategorized";
    catTotals.set(cat, (catTotals.get(cat) ?? 0) + amt);
  }

  const expensesByCategory = Array.from(catTotals.entries())
    .map(([category, total]) => ({ category, total: round2(total) }))
    .sort((a, b) => b.total - a.total);

  return {
    totalPurchaseInvoices: round2(totalPurchaseInvoices),
    totalPaidOnInvoices: round2(totalPaidOnInvoices),
    supplierOutstanding: round2(supplierOutstanding),
    currentInventoryAtCost: round2(currentInventoryAtCost),
    damagedStockLoss: round2(damagedStockLoss),
    expiredStockLoss: round2(expiredStockLoss),
    operatingExpensesTotal: round2(operatingExpensesTotal),
    expensesByCategory,
  };
}
