import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeRetailInventoryMetrics,
  getExpiryBucket,
  sortBatchesFEFO,
  suggestClearanceDiscount,
} from "../src/lib/inventory/metrics.ts";
import {
  mapSpreadsheetRowsToProducts,
  parseCsvRows,
  parseFlexibleDateCell,
  SAMPLE_IMPORT_CSV,
} from "../src/lib/inventory/import-parser.ts";
import {
  clearanceActionSchema,
  createProductSchema,
  stockAdjustmentSchema,
} from "../src/lib/validators/phase3.ts";

describe("Phase 3: FEFO sorting, expiry buckets & clearance safety", () => {
  const today = "2026-12-15";

  it("classifies batches into exact expiry buckets", () => {
    assert.equal(getExpiryBucket("2026-12-14", today), "expired");
    assert.equal(getExpiryBucket("2026-12-15", today), "expiring_3d");
    assert.equal(getExpiryBucket("2026-12-18", today), "expiring_3d");
    assert.equal(getExpiryBucket("2026-12-22", today), "expiring_7d");
    assert.equal(getExpiryBucket("2026-12-30", today), "expiring_15d");
    assert.equal(getExpiryBucket("2027-01-10", today), "expiring_30d");
    assert.equal(getExpiryBucket("2027-06-01", today), "healthy");
    assert.equal(getExpiryBucket(null, today), "none");
  });

  it("never suggests clearance discounts for expired items", () => {
    assert.equal(suggestClearanceDiscount("expired", 100, 120), null);
    assert.equal(suggestClearanceDiscount("healthy", 100, 120), null);

    const urgent = suggestClearanceDiscount("expiring_3d", 100, 120);
    assert.deepEqual(urgent, { discountPercent: 25, suggestedPrice: 75 });
  });

  it("sorts batches in FEFO order (earliest expiry first)", () => {
    const sorted = sortBatchesFEFO([
      { id: "no-exp", expiry_date: null },
      { id: "later", expiry_date: "2027-03-01" },
      { id: "soon", expiry_date: "2026-12-20" },
    ]);

    assert.deepEqual(
      sorted.map((b) => b.id),
      ["soon", "later", "no-exp"]
    );
  });

  it("computes retail investment, stock cost, selling value & excludes expired stock", () => {
    const metrics = computeRetailInventoryMetrics(
      [
        { id: "p1", low_stock_threshold: 5, is_active: true },
        { id: "p2", low_stock_threshold: 5, is_active: true },
        { id: "p3", low_stock_threshold: 5, is_active: true },
      ],
      [
        // Rice: 20 purchased @ 1000, 8 remaining @ 1250 selling
        {
          id: "b1",
          product_id: "p1",
          expiry_date: "2027-01-30",
          purchase_cost: 1000,
          mrp: 1400,
          selling_price: 1250,
          clearance_price: null,
          clearance_approved: false,
          qty_purchased: 20,
          qty_available: 8,
          qty_damaged: 1,
          is_blocked: false,
        },
        // Milk: 10 purchased @ 50, 4 remaining with approved clearance @ 40 (below low stock 5)
        {
          id: "b2",
          product_id: "p2",
          expiry_date: "2026-12-17",
          purchase_cost: 50,
          mrp: 64,
          selling_price: 60,
          clearance_price: 40,
          clearance_approved: true,
          qty_purchased: 10,
          qty_available: 4,
          qty_damaged: 0,
          is_blocked: false,
        },
        // Expired bread: excluded from sellable stock value -> p3 is out of sellable stock
        {
          id: "b3",
          product_id: "p3",
          expiry_date: "2026-12-10",
          purchase_cost: 30,
          mrp: 45,
          selling_price: 40,
          clearance_price: null,
          clearance_approved: false,
          qty_purchased: 5,
          qty_available: 5,
          qty_damaged: 0,
          is_blocked: false,
        },
      ],
      today
    );

    // Purchase investment: 20*1000 + 10*50 + 5*30 = 20650
    assert.equal(metrics.inventoryPurchaseCost, 20650);
    // Current sellable stock cost: 8*1000 + 4*50 = 8200
    assert.equal(metrics.currentStockCost, 8200);
    // Sellable value (using approved clearance ₹40 on p2): 8*1250 + 4*40 = 10160
    assert.equal(metrics.stockAtSellingPrice, 10160);
    assert.equal(metrics.potentialGrossMargin, 1960);
    assert.equal(metrics.lowStockProducts, 1);
    assert.equal(metrics.outOfStockProducts, 1);
    assert.equal(metrics.expiredBatches, 1);
    assert.equal(metrics.expiringSoonBatches, 1);
    assert.equal(metrics.damagedUnits, 1);
  });
});

describe("Phase 3: CSV & Excel import parsing", () => {
  it("parses sample CSV template and flexible DD-MM-YYYY / YYYY-MM-DD dates", () => {
    assert.equal(parseFlexibleDateCell("30-01-2027"), "2027-01-30");
    assert.equal(parseFlexibleDateCell("2026-12-18"), "2026-12-18");

    const raw = parseCsvRows(SAMPLE_IMPORT_CSV);
    const parsed = mapSpreadsheetRowsToProducts(raw);

    assert.equal(parsed.errors.length, 0);
    assert.equal(parsed.items.length, 3);
    assert.equal(parsed.items[0].name, "Rice 25 kg");
    assert.equal(parsed.items[0].purchaseCost, 1000);
    assert.equal(parsed.items[0].expiryDate, "2027-01-30");
    assert.equal(parsed.items[2].size, "M");
    assert.equal(parsed.items[2].colour, "Blue");
  });

  it("handles quoted commas and reports rows missing product name", () => {
    const csv = [
      "Product Name,Selling Price,Quantity",
      '"Basmati Rice, Premium",120,10',
      ",50,5",
    ].join("\n");

    const parsed = mapSpreadsheetRowsToProducts(parseCsvRows(csv));
    assert.equal(parsed.items.length, 1);
    assert.equal(parsed.items[0].name, "Basmati Rice, Premium");
    assert.equal(parsed.errors.length, 1);
  });

  it("parses Code,Product,Category,Qty on hand,Selling / unit CSV with embedded units & formatted numbers", () => {
    const csv = [
      "Code,Product,Category,Qty on hand,Selling / unit",
      "2FT-1INCH-GOLD-PATTI,2 ft 1inch gold patti,Other,46 PCS,100",
      'ALL-MIX-2/4,Floor tiles 2/4,Other,"1,128 SQFT",55',
      '1095-D,"kitchen, Bathroom wall tiles 12*18",Other,9 BOX,280',
      "GANAPATHI-2X2,Ganapathi -2x2,Other,0 PCS,1500",
    ].join("\n");

    const parsed = mapSpreadsheetRowsToProducts(parseCsvRows(csv));
    assert.equal(parsed.errors.length, 0);
    assert.equal(parsed.items.length, 4);
    assert.equal(parsed.items[0].sku, "2FT-1INCH-GOLD-PATTI");
    assert.equal(parsed.items[0].quantity, 46);
    assert.equal(parsed.items[0].unit, "pcs");
    assert.equal(parsed.items[0].sellingPrice, 100);
    assert.equal(parsed.items[0].mrp, 100);
    assert.equal(parsed.items[1].quantity, 1128);
    assert.equal(parsed.items[1].unit, "sqft");
    assert.equal(parsed.items[2].name, "kitchen, Bathroom wall tiles 12*18");
    assert.equal(parsed.items[2].unit, "box");
    assert.equal(parsed.items[3].quantity, 0);
  });
});

describe("Phase 3: Inventory input validation", () => {
  it("validates product creation, stock adjustments, and clearance actions", () => {
    assert.equal(
      createProductSchema.safeParse({
        name: "Rice 25 kg",
        unit: "bag",
        purchaseCost: 1000,
        mrp: 1400,
        sellingPrice: 1250,
        quantity: 20,
        batchNumber: "B-01",
        expiryDate: "2027-01-30",
      }).success,
      true
    );

    assert.equal(
      stockAdjustmentSchema.safeParse({
        batchId: "11111111-1111-4111-8111-111111111111",
        movementType: "damaged",
        quantity: 2,
        reason: "Torn bag",
      }).success,
      true
    );

    assert.equal(
      clearanceActionSchema.safeParse({
        batchId: "11111111-1111-4111-8111-111111111111",
        action: "approve_clearance",
        clearancePrice: 80,
      }).success,
      true
    );
  });
});
