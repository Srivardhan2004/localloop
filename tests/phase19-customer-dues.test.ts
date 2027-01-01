import assert from "node:assert/strict";
import test from "node:test";
import { createSaleSchema } from "../src/lib/validators/phase5.ts";
import {
  computeBillBalance,
  computeCustomerDueLedger,
  roundInr,
} from "../src/lib/sales/dues.ts";

test("roundInr rounds rupee values cleanly to 2 decimal places", () => {
  assert.equal(roundInr(100.236), 100.24);
  assert.equal(roundInr(49.994), 49.99);
  assert.equal(roundInr(Number.NaN), 0);
});

test("computeBillBalance computes due across full due, partial paid, settled, and refunded bills", () => {
  const fullDue = computeBillBalance({
    id: "sale-full",
    bill_number: "LL-001",
    customer_name: "Ramesh",
    customer_phone_e164: "+919876543210",
    total_amount: 500,
    payment_method: "other",
    payment_status: "paid",
    sold_at: "2027-01-01T10:00:00.000Z",
    payments: [],
  });
  assert.equal(fullDue.totalAmount, 500);
  assert.equal(fullDue.paidAmount, 0);
  assert.equal(fullDue.dueAmount, 500);

  const partial = computeBillBalance({
    id: "sale-partial",
    bill_number: "LL-002",
    customer_name: "Ramesh",
    customer_phone_e164: "+919876543210",
    total_amount: 500,
    payment_method: "other",
    payment_status: "paid",
    sold_at: "2027-01-01T11:00:00.000Z",
    payments: [{ amount: 150 }, { amount: 100 }],
  });
  assert.equal(partial.paidAmount, 250);
  assert.equal(partial.dueAmount, 250);

  const settled = computeBillBalance({
    id: "sale-paid",
    bill_number: "LL-003",
    customer_name: "Ramesh",
    customer_phone_e164: "+919876543210",
    total_amount: 500,
    payment_method: "upi",
    payment_status: "paid",
    sold_at: "2027-01-01T12:00:00.000Z",
    payments: [{ amount: 500 }],
  });
  assert.equal(settled.dueAmount, 0);

  const refunded = computeBillBalance({
    id: "sale-refunded",
    bill_number: "LL-004",
    customer_name: "Ramesh",
    customer_phone_e164: "+919876543210",
    total_amount: 500,
    payment_method: "cash",
    payment_status: "refunded",
    sold_at: "2027-01-01T13:00:00.000Z",
    payments: [],
  });
  assert.equal(refunded.dueAmount, 0);
});

test("computeCustomerDueLedger aggregates multiple due bills per customer and excludes settled bills", () => {
  const ledger = computeCustomerDueLedger([
    {
      id: "sale-1",
      bill_number: "LL-101",
      customer_name: "Ramesh Kumar",
      customer_phone_e164: "+919876543210",
      total_amount: 400,
      payment_method: "other",
      payment_status: "paid",
      sold_at: "2027-01-01T10:00:00.000Z",
      payments: [],
    },
    {
      id: "sale-2",
      bill_number: "LL-102",
      customer_name: "Ramesh Kumar",
      customer_phone_e164: "+919876543210",
      total_amount: 300,
      payment_method: "other",
      payment_status: "paid",
      sold_at: "2027-01-01T12:00:00.000Z",
      payments: [{ amount: 100 }],
    },
    {
      id: "sale-3",
      bill_number: "LL-103",
      customer_name: "Sita Devi",
      customer_phone_e164: "+919988776655",
      total_amount: 250,
      payment_method: "upi",
      payment_status: "paid",
      sold_at: "2027-01-01T13:00:00.000Z",
      payments: [{ amount: 250 }],
    },
    {
      id: "sale-4",
      bill_number: "LL-104",
      customer_name: "Anil Regular",
      customer_phone_e164: null,
      total_amount: 750,
      payment_method: "other",
      payment_status: "paid",
      sold_at: "2027-01-01T14:00:00.000Z",
      payments: [{ amount: 50 }],
    },
  ]);

  assert.equal(ledger.totalPendingDue, 1300);
  assert.equal(ledger.dueBills.length, 3);
  assert.equal(ledger.customers.length, 2);
  assert.equal(ledger.customers[0]?.customerName, "Anil Regular");
  assert.equal(ledger.customers[0]?.totalDue, 700);
  assert.equal(ledger.customers[1]?.customerName, "Ramesh Kumar");
  assert.equal(ledger.customers[1]?.totalDue, 600);
  assert.deepEqual(
    ledger.customers[1]?.bills.map((b) => b.billNumber),
    ["LL-102", "LL-101"]
  );
});

test("createSaleSchema requires customer name or phone for Pay Later / Due bills", () => {
  const missingCustomer = createSaleSchema.safeParse({
    idempotencyKey: "11111111-1111-4111-8111-111111111111",
    paymentMethod: "due",
    items: [
      {
        itemType: "service",
        name: "Haircut",
        unit: "service",
        quantity: 1,
        unitPrice: 200,
      },
    ],
  });
  assert.equal(missingCustomer.success, false);

  const validDue = createSaleSchema.safeParse({
    idempotencyKey: "11111111-1111-4111-8111-111111111111",
    customerName: "Ramesh",
    customerPhone: "9876543210",
    paymentMethod: "due",
    paidAmountNow: 50,
    items: [
      {
        itemType: "service",
        name: "Haircut",
        unit: "service",
        quantity: 1,
        unitPrice: 200,
      },
    ],
  });
  assert.equal(validDue.success, true);
});
