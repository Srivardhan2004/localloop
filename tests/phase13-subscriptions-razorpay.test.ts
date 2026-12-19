import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it } from "node:test";
import {
  computeMembershipCountdown,
  computePlatformSubscriptionMetrics,
  computeSubscriptionAmountInr,
  getSubscriptionPlanLimits,
  isMembershipActive,
  resolveOwnerPlanQuotas,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from "../src/lib/billing/subscriptions.ts";
import {
  adminAssignSubscriptionSchema,
  adminUpdatePlanSchema,
  createRazorpayOrderSchema,
  reviewUpiSubscriptionSchema,
  saveAdminSubscriptionUpiSchema,
  submitOwnerUpiSubscriptionSchema,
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

    assert.equal(
      saveAdminSubscriptionUpiSchema.safeParse({
        action: "save_admin_upi",
        upiId: "srivardhan@okaxis",
        payeeName: "LocalLoop Platform",
        qrImage: "",
      }).success,
      true
    );

    assert.equal(
      submitOwnerUpiSubscriptionSchema.safeParse({
        action: "submit_upi_payment",
        planCode: "growth",
        billingCycle: "yearly",
        utrReference: "435198204112",
      }).success,
      true
    );

    assert.equal(
      reviewUpiSubscriptionSchema.safeParse({
        action: "approve_upi_payment",
        subscriptionId: "11111111-1111-4111-8111-111111111111",
      }).success,
      true
    );

    const activeCountdown = computeMembershipCountdown({
      subscriptions: [
        {
          plan_name: "Growth",
          status: "active",
          ends_at: "2027-02-17T00:00:00.000Z",
        },
      ],
      pilotMode: false,
      now: new Date("2026-12-19T00:00:00.000Z"),
    });
    assert.equal(activeCountdown.state, "active");
    assert.equal(activeCountdown.monthsRemaining, 2);
    assert.equal(activeCountdown.daysRemaining, 0);

    const pendingCountdown = computeMembershipCountdown({
      subscriptions: [
        { plan_name: "Starter", status: "pending", ends_at: null },
      ],
      pilotMode: true,
    });
    assert.equal(pendingCountdown.state, "pending_verification");

    const basic = getSubscriptionPlanLimits("starter");
    const medium = getSubscriptionPlanLimits("growth");
    const premium = getSubscriptionPlanLimits("premium");
    assert.equal(basic.displayName, "Basic");
    assert.equal(basic.maxBusinesses, 1);
    assert.equal(basic.maxStaff, 3);
    assert.equal(medium.displayName, "Medium");
    assert.equal(medium.maxBusinesses, 3);
    assert.equal(medium.maxStaff, 10);
    assert.equal(premium.displayName, "Premium");
    assert.equal(premium.maxBusinesses, 10);
    assert.equal(premium.maxStaff, 30);

    assert.equal(
      isMembershipActive(
        [{ status: "active", ends_at: "2027-02-17T00:00:00.000Z" }],
        new Date("2026-12-19T00:00:00.000Z")
      ),
      true
    );
    assert.equal(
      isMembershipActive(
        [{ status: "pending", ends_at: null }],
        new Date("2026-12-19T00:00:00.000Z")
      ),
      false
    );
  });

  it("resolves owner-level Basic (1 biz/3 staff), Medium (3 biz/10 staff) & Premium (10 biz/30 staff) quotas", () => {
    const futureEnd = "2027-06-01T00:00:00.000Z";
    const now = new Date("2026-12-19T00:00:00.000Z");

    const basicQuota = resolveOwnerPlanQuotas({
      subscriptions: [{ plan_code: "starter", status: "active", ends_at: futureEnd }],
      businessCount: 1,
      totalStaffCount: 3,
      now,
    });
    assert.equal(basicQuota.displayName, "Basic");
    assert.equal(basicQuota.maxBusinesses, 1);
    assert.equal(basicQuota.maxStaff, 3);
    assert.equal(basicQuota.canAddBusiness, false);
    assert.equal(basicQuota.canAddStaff, false);

    const mediumQuota = resolveOwnerPlanQuotas({
      subscriptions: [{ plan_code: "growth", status: "active", ends_at: futureEnd }],
      businessCount: 2,
      totalStaffCount: 7,
      now,
    });
    assert.equal(mediumQuota.displayName, "Medium");
    assert.equal(mediumQuota.maxBusinesses, 3);
    assert.equal(mediumQuota.maxStaff, 10);
    assert.equal(mediumQuota.remainingBusinesses, 1);
    assert.equal(mediumQuota.remainingStaff, 3);
    assert.equal(mediumQuota.canAddBusiness, true);
    assert.equal(mediumQuota.canAddStaff, true);

    const premiumQuota = resolveOwnerPlanQuotas({
      subscriptions: [
        { plan_code: "starter", status: "active", ends_at: futureEnd },
        { plan_code: "premium", status: "active", ends_at: futureEnd },
      ],
      businessCount: 6,
      totalStaffCount: 24,
      now,
    });
    assert.equal(premiumQuota.displayName, "Premium");
    assert.equal(premiumQuota.maxBusinesses, 10);
    assert.equal(premiumQuota.maxStaff, 30);
    assert.equal(premiumQuota.remainingBusinesses, 4);
    assert.equal(premiumQuota.remainingStaff, 6);
    assert.equal(premiumQuota.canAddBusiness, true);
    assert.equal(premiumQuota.canAddStaff, true);
  });
});
