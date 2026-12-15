import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it } from "node:test";
import {
  computePlatformSubscriptionMetrics,
  computeSubscriptionAmountInr,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from "../src/lib/billing/subscriptions.ts";
import {
  adminAssignSubscriptionSchema,
  adminUpdatePlanSchema,
  createRazorpayOrderSchema,
  verifyRazorpayPaymentSchema,
} from "../src/lib/validators/phase13.ts";

describe("Phase 13: Razorpay signature verification & subscription metrics", () => {
  it("verifies valid Razorpay payment signatures and rejects tampering", () => {
    const secret = "rzp_test_secret_123";
    const orderId = "order_ABC123";
    const paymentId = "pay_XYZ789";
    const signature = crypto
      .createHmac("sha256", secret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    assert.equal(
      verifyRazorpayPaymentSignature({
        orderId,
        paymentId,
        signature,
        secret,
      }),
      true
    );

    assert.equal(
      verifyRazorpayPaymentSignature({
        orderId,
        paymentId: "pay_TAMPERED",
        signature,
        secret,
      }),
      false
    );
  });

  it("verifies Razorpay webhook raw body HMAC signatures", () => {
    const webhookSecret = "whsec_localloop_test";
    const rawBody = JSON.stringify({ event: "payment.captured" });
    const sig = crypto
      .createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");

    assert.equal(
      verifyRazorpayWebhookSignature({
        rawBody,
        signature: sig,
        webhookSecret,
      }),
      true
    );
    assert.equal(
      verifyRazorpayWebhookSignature({
        rawBody: rawBody + " ",
        signature: sig,
        webhookSecret,
      }),
      false
    );
  });

  it("computes cycle pricing and platform MRR excluding pilot accounts", () => {
    assert.equal(computeSubscriptionAmountInr(499, "monthly"), 499);
    assert.equal(computeSubscriptionAmountInr(499, "yearly"), 4990);

    const metrics = computePlatformSubscriptionMetrics({
      subscriptions: [
        { status: "pilot", amount_inr: 0, billing_cycle: "monthly" },
        { status: "active", amount_inr: 499, billing_cycle: "monthly" },
        { status: "active", amount_inr: 12000, billing_cycle: "yearly" },
      ],
      invoices: [
        { status: "paid", amount_inr: 499 },
        { status: "failed", amount_inr: 999 },
      ],
    });

    assert.equal(metrics.pilotSubscriptions, 1);
    assert.equal(metrics.activePaidSubscriptions, 2);
    assert.equal(metrics.monthlyRecurringRevenueInr, 1499);
    assert.equal(metrics.collectedRevenueInr, 499);
    assert.equal(metrics.failedPaymentsCount, 1);
  });
});

describe("Phase 13: Subscription Zod schemas", () => {
  it("validates orders, payment verification, and admin plan updates", () => {
    assert.equal(
      createRazorpayOrderSchema.safeParse({
        action: "create_order",
        planCode: "growth",
        billingCycle: "monthly",
      }).success,
      true
    );

    assert.equal(
      verifyRazorpayPaymentSchema.safeParse({
        action: "verify_payment",
        planCode: "growth",
        razorpayOrderId: "order_123456",
        razorpayPaymentId: "pay_123456",
        razorpaySignature: "0123456789abcdef0123456789abcdef",
      }).success,
      true
    );

    assert.equal(
      adminUpdatePlanSchema.safeParse({
        action: "update_plan",
        planCode: "starter",
        name: "Starter",
        monthlyPriceInr: 299,
        maxBranches: 1,
        dailyMessageLimit: 250,
        isActive: true,
      }).success,
      true
    );

    assert.equal(
      adminAssignSubscriptionSchema.safeParse({
        action: "admin_assign",
        businessId: "11111111-1111-4111-8111-111111111111",
        planCode: "pilot",
        status: "pilot",
        durationDays: 30,
      }).success,
      true
    );
  });
});
