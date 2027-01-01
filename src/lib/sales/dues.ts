export interface RawPaymentRow {
  id?: string;
  amount: number | string;
  payment_method?: string;
  reference_no?: string | null;
  paid_at?: string;
}

export interface RawDueSaleRow {
  id: string;
  bill_number: string;
  customer_name: string | null;
  customer_phone_e164: string | null;
  subtotal_amount?: number | string;
  discount_amount?: number | string;
  tax_amount?: number | string;
  total_amount: number | string;
  payment_method: string;
  payment_status: string;
  sold_at: string;
  notes?: string | null;
  payments?: RawPaymentRow[] | null;
  sale_items?: Array<{
    item_name: string;
    quantity: number | string;
    line_total: number | string;
  }> | null;
}

export interface ComputedDueBill {
  saleId: string;
  billNumber: string;
  customerName: string;
  customerPhone: string | null;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  soldAt: string;
  itemsSummary: string;
  notes: string | null;
  payments: Array<{
    amount: number;
    paymentMethod: string;
    referenceNo: string | null;
    paidAt: string;
  }>;
}

export interface CustomerDueAccount {
  customerKey: string;
  customerName: string;
  customerPhone: string | null;
  totalBilled: number;
  totalPaid: number;
  totalDue: number;
  billsCount: number;
  latestSoldAt: string;
  bills: ComputedDueBill[];
}

export interface DueClaimRecord {
  id: string;
  saleId: string;
  billNumber: string;
  customerName: string;
  customerPhone: string | null;
  amount: number;
  utrReference: string;
  note: string;
  submittedAt: string;
}

export function roundInr(value: number): number {
  return Math.round(Number(value || 0) * 100) / 100;
}

export function computeBillBalance(sale: RawDueSaleRow): ComputedDueBill {
  const totalAmount = Math.max(0, roundInr(Number(sale.total_amount) || 0));
  const rawPayments = Array.isArray(sale.payments) ? sale.payments : [];
  const paidAmount = roundInr(
    rawPayments.reduce((sum, p) => sum + Math.max(0, Number(p.amount) || 0), 0)
  );
  const dueAmount =
    sale.payment_status === "refunded"
      ? 0
      : Math.max(0, roundInr(totalAmount - paidAmount));

  const items = Array.isArray(sale.sale_items) ? sale.sale_items : [];
  const itemsSummary = items
    .slice(0, 3)
    .map((it) => `${it.item_name} x${Number(it.quantity) || 1}`)
    .join(", ")
    .concat(items.length > 3 ? ` +${items.length - 3} more` : "");

  return {
    saleId: sale.id,
    billNumber: sale.bill_number,
    customerName: sale.customer_name?.trim() || "Regular Customer",
    customerPhone: sale.customer_phone_e164?.trim() || null,
    totalAmount,
    paidAmount,
    dueAmount,
    soldAt: sale.sold_at,
    itemsSummary,
    notes: sale.notes ?? null,
    payments: rawPayments.map((p) => ({
      amount: roundInr(Number(p.amount) || 0),
      paymentMethod: String(p.payment_method || "cash"),
      referenceNo: p.reference_no ?? null,
      paidAt: p.paid_at ?? sale.sold_at,
    })),
  };
}

export function computeCustomerDueLedger(sales: RawDueSaleRow[]): {
  dueBills: ComputedDueBill[];
  customers: CustomerDueAccount[];
  totalPendingDue: number;
} {
  const dueBills = sales
    .map(computeBillBalance)
    .filter((b) => b.dueAmount > 0.009)
    .sort((a, b) => b.soldAt.localeCompare(a.soldAt));

  const map = new Map<string, CustomerDueAccount>();

  for (const bill of dueBills) {
    const key =
      bill.customerPhone ||
      `name:${bill.customerName.toLowerCase()}` ||
      bill.saleId;

    const existing = map.get(key);
    if (existing) {
      existing.totalBilled = roundInr(existing.totalBilled + bill.totalAmount);
      existing.totalPaid = roundInr(existing.totalPaid + bill.paidAmount);
      existing.totalDue = roundInr(existing.totalDue + bill.dueAmount);
      existing.billsCount += 1;
      if (bill.soldAt > existing.latestSoldAt) {
        existing.latestSoldAt = bill.soldAt;
      }
      if (existing.customerName === "Regular Customer" && bill.customerName !== "Regular Customer") {
        existing.customerName = bill.customerName;
      }
      existing.bills.push(bill);
    } else {
      map.set(key, {
        customerKey: key,
        customerName: bill.customerName,
        customerPhone: bill.customerPhone,
        totalBilled: bill.totalAmount,
        totalPaid: bill.paidAmount,
        totalDue: bill.dueAmount,
        billsCount: 1,
        latestSoldAt: bill.soldAt,
        bills: [bill],
      });
    }
  }

  const customers = Array.from(map.values()).sort(
    (a, b) => b.totalDue - a.totalDue
  );
  const totalPendingDue = roundInr(
    customers.reduce((sum, c) => sum + c.totalDue, 0)
  );

  return { dueBills, customers, totalPendingDue };
}
