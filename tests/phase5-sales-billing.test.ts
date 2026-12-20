import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  allocateFefoBatches,
  computeSalesProfitSummary,
  computeSaleTotals,
} from "../src/lib/sales/billing.ts";
import {
  buildReceiptUrl,
  signReceiptToken,
  verifyReceiptToken,
} from "../src/lib/sales/receipt-token.ts";
import {
  buildUpiPaymentUri,
  isValidQrImageDataUrl,
  isValidUpiId,
} from "../src/lib/sales/upi.ts";
import {
  createSaleSchema,
  refundSaleSchema,
} from "../src/lib/validators/phase5.ts";

describe("Phase 5: FEFO batch allocation & expiry blocking at POS", () => {
  const today = "2026-12-15";

  it("allocates oldest non-expired batch first (FEFO) and applies approved clearance price", () => {
    const res = allocateFefoBatches(
      [
        // Expired batch -> MUST be skipped!
        {
          id: "expired-batch",
          expiry_date: "2026-12-10",
          purchase_cost: 40,
          selling_price: 60,
          clearance_price: 30,
          clearance_approved: true,
          qty_available: 20,
          is_blocked: false,
        },
        // Later batch
        {
          id: "later-batch",
          expiry_date: "2027-02-01",
          purchase_cost: 50,
          selling_price: 65,
          clearance_price: null,
          clearance_approved: false,
          qty_available: 10,
          is_blocked: false,
        },
        // Earliest valid batch with approved clearance price
        {
          id: "soon-batch",
          expiry_date: "2026-12-18",
          purchase_cost: 45,
          selling_price: 60,
          clearance_price: 48,
          clearance_approved: true,
          qty_available: 3,
          is_blocked: false,
        },
      ],
      5,
      today
    );

    assert.equal(res.ok, true);
    if (res.ok) {
      assert.deepEqual(res.allocations, [
        { batchId: "soon-batch", quantity: 3, unitPrice: 48, unitCost: 45 },
        { batchId: "later-batch", quantity: 2, unitPrice: 65, unitCost: 50 },
      ]);
    }
  });

  it("rejects sales when only expired or blocked stock remains", () => {
    const res = allocateFefoBatches(
      [
        {
          id: "expired-only",
          expiry_date: "2026-12-12",
          purchase_cost: 40,
          selling_price: 60,
          clearance_price: null,
          clearance_approved: false,
          qty_available: 15,
          is_blocked: false,
        },
      ],
      1,
      today
    );

    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.availableQty, 0);
    }
  });
});

describe("Phase 5: Sale totals & net profit computation", () => {
  it("computes subtotal, capped discount, tax, total, and COGS", () => {
    const totals = computeSaleTotals({
      lines: [
        { quantity: 2, unitPrice: 100, unitCost: 70 },
        { quantity: 1, unitPrice: 50, unitCost: 30 },
      ],
      billDiscount: 20,
      taxRatePercent: 10,
    });

    assert.equal(totals.subtotalAmount, 250);
    assert.equal(totals.discountAmount, 20);
    assert.equal(totals.taxAmount, 23); // 10% of (250 - 20)
    assert.equal(totals.totalAmount, 253);
    assert.equal(totals.cogsAmount, 170);
  });

  it("computes today, monthly, yearly sales, gross profit & estimated net profit", () => {
    const summary = computeSalesProfitSummary({
      now: new Date("2026-12-15T12:00:00Z"),
      sales: [
        {
          total_amount: 1000,
          discount_amount: 50,
          cogs_amount: 600,
          payment_status: "paid",
          sold_at: "2026-12-15T10:00:00Z",
        },
        {
          total_amount: 500,
          discount_amount: 0,
          cogs_amount: 300,
          payment_status: "paid",
          sold_at: "2026-12-01T10:00:00Z",
        },
        {
          total_amount: 200,
          discount_amount: 0,
          cogs_amount: 100,
          payment_status: "refunded",
          sold_at: "2026-12-15T09:00:00Z",
        },
      ],
      refunds: [{ amount: 200, refunded_at: "2026-12-15T09:30:00Z" }],
      operatingExpensesTotal: 300,
      damagedStockLoss: 50,
      expiredStockLoss: 20,
    });

    assert.equal(summary.todaySales, 1000);
    assert.equal(summary.monthlySales, 1500);
    assert.equal(summary.yearlySales, 1500);
    assert.equal(summary.netSalesRevenue, 1300); // 1500 gross - 200 refund
    assert.equal(summary.cogs, 900);
    assert.equal(summary.grossProfit, 400);
    assert.equal(summary.estimatedNetProfit, 30); // 400 - 300 - 50 - 20
  });
});

describe("Phase 5: POS & refund Zod validation", () => {
  it("validates mixed product + service sale payloads and normalizes customer mobile", () => {
    const parsed = createSaleSchema.safeParse({
      idempotencyKey: "12345678-abcd-efgh",
      customerName: "Anitha",
      customerPhone: "9876543210",
      paymentMethod: "upi",
      billDiscount: 10,
      taxRatePercent: 5,
      items: [
        {
          itemType: "product",
          productId: "11111111-1111-4111-8111-111111111111",
          variantId: "22222222-2222-4222-8222-222222222222",
          quantity: 2,
        },
        {
          itemType: "service",
          name: "Express Delivery",
          unit: "service",
          quantity: 1,
          unitPrice: 30,
        },
      ],
    });

    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.customerPhone, "+919876543210");
    }

    assert.equal(
      refundSaleSchema.safeParse({
        paymentMethod: "cash",
        reason: "Damaged seal",
        restock: false,
      }).success,
      true
    );
  });

  it("validates UPI IDs and builds compliant NPCI UPI payment QR URIs", () => {
    assert.equal(isValidUpiId("srisai.kirana@okaxis"), true);
    assert.equal(isValidUpiId("invalid-upi"), false);

    const uri = buildUpiPaymentUri({
      upiId: "srisai.kirana@okaxis",
      businessName: "Sri Sai Kirana Mart",
      amount: 1250,
      note: "LL-WK-001",
    });
    assert.ok(uri.startsWith("upi://pay?"));
    assert.match(uri, /pa=srisai\.kirana%40okaxis/);
    assert.match(uri, /am=1250\.00/);
    assert.match(uri, /cu=INR/);

    assert.equal(isValidQrImageDataUrl(""), true);
    assert.equal(
      isValidQrImageDataUrl("data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=="),
      true
    );
    assert.equal(
      isValidQrImageDataUrl("data:image/svg+xml;base64,PHN2Zz4="),
      false
    );
    assert.equal(isValidQrImageDataUrl("https://evil.example/qr.png"), false);
  });

  it("signs and verifies digital receipt URL tokens safely", () => {
    const saleId = "11111111-1111-4111-8111-111111111111";
    const token = signReceiptToken(saleId);
    assert.equal(token.length, 24);
    assert.equal(verifyReceiptToken(saleId, token), true);
    assert.equal(verifyReceiptToken(saleId, "tampered0000000000000000"), false);
    assert.equal(verifyReceiptToken("22222222-2222-4222-8222-222222222222", token), false);

    const url = buildReceiptUrl({
      origin: "https://localloop-two-red.vercel.app/",
      saleId,
    });
    assert.equal(
      url,
      `https://localloop-two-red.vercel.app/receipt/${saleId}?t=${token}`
    );
  });
});
