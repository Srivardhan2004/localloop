import { getTodayIsoDate } from "../inventory/metrics.ts";

export interface LoyaltyProgramRule {
  program_type: "visit_based" | "points_based" | "spend_milestone";
  visits_required: number;
  points_per_100: number;
  points_to_redeem: number;
  spend_milestone_amount: number;
  min_spend_per_visit: number;
  reward_type: "free_service" | "free_product" | "percentage_discount" | "fixed_discount";
  reward_title: string;
  reward_value: number;
  reward_expiry_days: number | null;
  is_active: boolean;
}

export interface LoyaltyEarnOutcome {
  qualified: boolean;
  visitsDelta: number;
  pointsDelta: number;
  nextCurrentVisits: number;
  nextPointsBalance: number;
  rewardsUnlocked: number;
  reason?: string;
}

export function computeLoyaltyEarn(input: {
  program: LoyaltyProgramRule;
  currentVisits: number;
  pointsBalance: number;
  billAmount: number;
}): LoyaltyEarnOutcome {
  const { program, currentVisits, pointsBalance, billAmount } = input;

  if (!program.is_active) {
    return {
      qualified: false,
      visitsDelta: 0,
      pointsDelta: 0,
      nextCurrentVisits: currentVisits,
      nextPointsBalance: pointsBalance,
      rewardsUnlocked: 0,
      reason: "Loyalty program is paused.",
    };
  }

  if (billAmount < program.min_spend_per_visit) {
    return {
      qualified: false,
      visitsDelta: 0,
      pointsDelta: 0,
      nextCurrentVisits: currentVisits,
      nextPointsBalance: pointsBalance,
      rewardsUnlocked: 0,
      reason: `Bill ₹${billAmount} is below minimum ₹${program.min_spend_per_visit} required per visit.`,
    };
  }

  if (program.program_type === "visit_based") {
    const totalVisits = currentVisits + 1;
    const req = Math.max(1, program.visits_required);
    const unlocked = Math.floor(totalVisits / req);
    return {
      qualified: true,
      visitsDelta: 1,
      pointsDelta: 0,
      nextCurrentVisits: totalVisits % req,
      nextPointsBalance: pointsBalance,
      rewardsUnlocked: unlocked,
    };
  }

  if (program.program_type === "points_based") {
    const earned = Math.floor((billAmount / 100) * program.points_per_100);
    if (earned <= 0) {
      return {
        qualified: false,
        visitsDelta: 0,
        pointsDelta: 0,
        nextCurrentVisits: currentVisits,
        nextPointsBalance: pointsBalance,
        rewardsUnlocked: 0,
        reason: "Bill amount did not earn at least 1 loyalty point.",
      };
    }

    const combined = pointsBalance + earned;
    const threshold = Math.max(1, program.points_to_redeem);
    const unlocked = Math.floor(combined / threshold);

    return {
      qualified: true,
      visitsDelta: 1,
      pointsDelta: earned,
      nextCurrentVisits: currentVisits + 1,
      nextPointsBalance: combined % threshold,
      rewardsUnlocked: unlocked,
    };
  }

  // spend_milestone: accumulate spend rupees in points_balance
  const spendEarned = Math.floor(billAmount);
  const milestone = Math.max(1, Math.floor(program.spend_milestone_amount));
  const combinedSpend = pointsBalance + spendEarned;
  const unlocked = Math.floor(combinedSpend / milestone);

  return {
    qualified: true,
    visitsDelta: 1,
    pointsDelta: spendEarned,
    nextCurrentVisits: currentVisits + 1,
    nextPointsBalance: combinedSpend % milestone,
    rewardsUnlocked: unlocked,
  };
}

export interface CouponRule {
  code: string;
  discount_type: "percentage" | "fixed";
  discount_value: number;
  min_order_amount: number;
  max_discount_amount: number | null;
  max_redemptions: number | null;
  per_customer_limit: number;
  times_redeemed: number;
  valid_from: string | null;
  valid_until: string | null;
  is_active: boolean;
}

export function evaluateCouponDiscount(input: {
  coupon: CouponRule;
  subtotal: number;
  customerRedemptionCount: number;
  todayIso?: string;
}):
  | { ok: true; discountAmount: number }
  | { ok: false; error: string } {
  const { coupon, subtotal, customerRedemptionCount } = input;
  const todayIso = input.todayIso ?? getTodayIsoDate();

  if (!coupon.is_active) {
    return { ok: false, error: `Coupon ${coupon.code} is inactive.` };
  }
  if (coupon.valid_from && todayIso < coupon.valid_from) {
    return { ok: false, error: `Coupon ${coupon.code} is not active yet.` };
  }
  if (coupon.valid_until && todayIso > coupon.valid_until) {
    return { ok: false, error: `Coupon ${coupon.code} has expired.` };
  }
  if (subtotal < coupon.min_order_amount) {
    return {
      ok: false,
      error: `Minimum order of ₹${coupon.min_order_amount} required for ${coupon.code}.`,
    };
  }
  if (
    coupon.max_redemptions !== null &&
    coupon.times_redeemed >= coupon.max_redemptions
  ) {
    return {
      ok: false,
      error: `Coupon ${coupon.code} has reached its maximum redemption limit.`,
    };
  }
  if (customerRedemptionCount >= coupon.per_customer_limit) {
    return {
      ok: false,
      error: `Customer has already used coupon ${coupon.code} the maximum allowed times.`,
    };
  }

  let discount =
    coupon.discount_type === "percentage"
      ? (subtotal * coupon.discount_value) / 100
      : coupon.discount_value;

  if (coupon.max_discount_amount !== null) {
    discount = Math.min(discount, coupon.max_discount_amount);
  }

  discount = Math.max(0, Math.min(subtotal, Math.round(discount * 100) / 100));

  return { ok: true, discountAmount: discount };
}
