import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeFinanceSummary,
  computePurchasePaymentStatus,
} from "../src/lib/finance/metrics.ts";
import {
  createExpenseSchema,
  createPurchaseSchema,
  createSupplierSchema,
  recordSupplierPaymentSchema,
} from "../src/lib/validators/phase4.ts";

describe("Phase 4: Purchase payment status & finance summary", () => {
  it("computes unpaid, partial, and paid invoice statuses accurately", () => {
    assert.equal(computePurchasePaymentStatus(1000, 0), "unpaid");
    assert.equal(computePurchasePaymentStatus(1000, 400), "partial");
    assert.equal(computePurchasePaymentStatus(1000, 1000), "paid");
  });

  it("computes purchase totals, payables, stock losses, and expenses by category", () => {
    const summary = computeFinanceSummary({
      todayIso: "2026-12-15",
      batches: [
        {
          expiry_date: "2027-01-30",
          purchase_cost: 100,
          qty_available: 10,
          qty_damaged: 2,
          is_blocked: false,
        },
        {
          expiry_date: "2026-12-10", // expired -> counts as expiredStockLoss
          purchase_cost: 50,
          qty_available: 3,
          qty_damaged: 0,
          is_blocked: false,
        },
      ],
      purchases: [
        { total_amount: 5000, paid_amount: 2000 },
        { total_amount: 3000, paid_amount: 3000 },
      ],
      suppliers: [{ outstanding_balance: 3000 }],
      expenses: [
        { amount: 8000, category_name: "Rent" },
        { amount: 1500, category_name: "Electricity" },
        { amount: 2500, category_name: "Rent" },
      ],
    });

    assert.equal(summary.totalPurchaseInvoices, 8000);
    assert.equal(summary.totalPaidOnInvoices, 5000);
    assert.equal(summary.supplierOutstanding, 3000);
    assert.equal(summary.currentInventoryAtCost, 1000);
    assert.equal(summary.damagedStockLoss, 200);
    assert.equal(summary.expiredStockLoss, 150);
    assert.equal(summary.operatingExpensesTotal, 12000);
    assert.deepEqual(summary.expensesByCategory, [
      { category: "Rent", total: 10500 },
      { category: "Electricity", total: 1500 },
    ]);
  });
});

describe("Phase 4: Supplier, purchase, payment & expense validation", () => {
  it("validates supplier and phone normalization", () => {
    const sup = createSupplierSchema.safeParse({
      name: "ABC Traders",
      phone: "9876543210",
      gstin: "36ABCDE1234F1Z5",
    });
    assert.equal(sup.success, true);
    if (sup.success) {
      assert.equal(sup.data.phone, "+919876543210");
    }
  });

  it("validates purchase invoices, supplier payments, and expenses", () => {
    assert.equal(
      createPurchaseSchema.safeParse({
        supplierId: "11111111-1111-4111-8111-111111111111",
        invoiceNumber: "INV-001",
        taxAmount: 100,
        paidAmount: 500,
        items: [
          {
            productId: "22222222-2222-4222-8222-222222222222",
            variantId: "33333333-3333-4333-8333-333333333333",
            batchNumber: "B-01",
            quantity: 10,
            unitCost: 100,
            mrp: 140,
            sellingPrice: 125,
          },
        ],
      }).success,
      true
    );

    assert.equal(
      recordSupplierPaymentSchema.safeParse({
        supplierId: "11111111-1111-4111-8111-111111111111",
        amount: 500,
        paymentMethod: "upi",
        referenceNo: "UTR123456",
      }).success,
      true
    );

    assert.equal(
      createExpenseSchema.safeParse({
        title: "December Electricity Bill",
        categoryName: "Electricity",
        amount: 2450,
        paymentMethod: "upi",
      }).success,
      true
    );
  });
});
