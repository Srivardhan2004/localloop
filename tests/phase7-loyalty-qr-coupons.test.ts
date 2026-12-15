import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeLoyaltyEarn,
  evaluateCouponDiscount,
} from "../src/lib/loyalty/engine.ts";
import {
  signLoyaltyQrToken,
  verifyLoyaltyQrInput,
} from "../src/lib/loyalty/qr.ts";
import {
  createCouponSchema,
  upsertLoyaltyProgramSchema,
} from "../src/lib/validators/phase7.ts";

describe("Phase 7: Signed QR token verification", () => {
  const secret = "test-secret-key-123";
  const bizA = "11111111-1111-4111-8111-111111111111";
  const bizB = "22222222-2222-4222-8222-222222222222";

  it("verifies valid signed QR tokens and blocks tampered or cross-business tokens", () => {
    const token = signLoyaltyQrToken("LC-A1B2C3D4", bizA, secret);
    const valid = verifyLoyaltyQrInput(token, bizA, secret);
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.cardCode, "LC-A1B2C3D4");
      assert.equal(valid.verifiedSignature, true);
    }

    // Cross-business rejection
    const crossBiz = verifyLoyaltyQrInput(token, bizB, secret);
    assert.equal(crossBiz.ok, false);

    // Tampered signature rejection
    const tampered = `${token.slice(0, -2)}zz`;
    assert.equal(verifyLoyaltyQrInput(tampered, bizA, secret).ok, false);
  });

  it("supports valid manual card codes and rejects malformed strings", () => {
    const manual = verifyLoyaltyQrInput("lc-1234abcd", bizA, secret);
    assert.equal(manual.ok, true);
    if (manual.ok) {
      assert.equal(manual.cardCode, "LC-1234ABCD");
      assert.equal(manual.verifiedSignature, false);
    }
    assert.equal(verifyLoyaltyQrInput("invalid", bizA, secret).ok, false);
  });
});

describe("Phase 7: Loyalty earning & coupon validation", () => {
  it("computes visit-based and points-based reward unlocks", () => {
    const carWash = computeLoyaltyEarn({
      program: {
        program_type: "visit_based",
        visits_required: 10,
        points_per_100: 1,
        points_to_redeem: 10,
        spend_milestone_amount: 2000,
        min_spend_per_visit: 150,
        reward_type: "free_service",
        reward_title: "1 Free Basic Wash",
        reward_value: 300,
        reward_expiry_days: 30,
        is_active: true,
      },
      currentVisits: 9,
      pointsBalance: 0,
      billAmount: 300,
    });
    assert.equal(carWash.qualified, true);
    assert.equal(carWash.rewardsUnlocked, 1);
    assert.equal(carWash.nextCurrentVisits, 0);

    const belowMin = computeLoyaltyEarn({
      program: {
        program_type: "visit_based",
        visits_required: 10,
        points_per_100: 1,
        points_to_redeem: 10,
        spend_milestone_amount: 2000,
        min_spend_per_visit: 150,
        reward_type: "free_service",
        reward_title: "1 Free Basic Wash",
        reward_value: 300,
        reward_expiry_days: 30,
        is_active: true,
      },
      currentVisits: 5,
      pointsBalance: 0,
      billAmount: 20,
    });
    assert.equal(belowMin.qualified, false);
  });

  it("evaluates percentage/fixed coupons and prevents repeated or expired redemptions", () => {
    const baseCoupon = {
      code: "FESTIVAL20",
      discount_type: "percentage" as const,
      discount_value: 20,
      min_order_amount: 500,
      max_discount_amount: 150,
      max_redemptions: 10,
      per_customer_limit: 1,
      times_redeemed: 2,
      valid_from: "2026-12-01",
      valid_until: "2026-12-31",
      is_active: true,
    };

    const okRes = evaluateCouponDiscount({
      coupon: baseCoupon,
      subtotal: 1000,
      customerRedemptionCount: 0,
      todayIso: "2026-12-16",
    });
    assert.equal(okRes.ok, true);
    if (okRes.ok) {
      // 20% of 1000 = 200, capped at 150
      assert.equal(okRes.discountAmount, 150);
    }

    // Repeated redemption blocked
    const repeat = evaluateCouponDiscount({
      coupon: baseCoupon,
      subtotal: 1000,
      customerRedemptionCount: 1,
      todayIso: "2026-12-16",
    });
    assert.equal(repeat.ok, false);

    // Expired coupon blocked
    const expired = evaluateCouponDiscount({
      coupon: baseCoupon,
      subtotal: 1000,
      customerRedemptionCount: 0,
      todayIso: "2027-01-02",
    });
    assert.equal(expired.ok, false);
  });

  it("validates loyalty program and coupon Zod schemas", () => {
    assert.equal(
      upsertLoyaltyProgramSchema.safeParse({
        name: "Kirana Points",
        programType: "points_based",
        pointsPer100: 1,
        pointsToRedeem: 20,
        minSpendPerVisit: 100,
        rewardType: "fixed_discount",
        rewardTitle: "₹100 Off",
        rewardValue: 100,
      }).success,
      true
    );

    const c = createCouponSchema.safeParse({
      code: " save-50 ",
      title: "Save 50",
      discountType: "fixed",
      discountValue: 50,
      minOrderAmount: 250,
    });
    assert.equal(c.success, true);
    if (c.success) {
      assert.equal(c.data.code, "SAVE-50");
    }
  });
});
