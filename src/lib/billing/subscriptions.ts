import crypto from "node:crypto";

export interface PlanDefinition {
  code: "starter" | "growth" | "premium";
  name: string;
  tierLabel: string;
  monthly_price_inr: number;
  max_branches: number;
  max_staff: number;
  daily_message_limit: number;
  features: string[];
  is_active: boolean;
}

export const DEFAULT_SUBSCRIPTION_PLANS: PlanDefinition[] = [
  {
    code: "starter",
    name: "Basic",
    tierLabel: "Basic (1 Business · 3 Staff)",
    monthly_price_inr: 299,
    max_branches: 1,
    max_staff: 3,
    daily_message_limit: 250,
    features: [
      "1 Business · up to 3 Staff members",
      "Core inventory & POS billing",
      "Customer CRM & digital QR loyalty card",
    ],
    is_active: true,
  },
  {
    code: "growth",
    name: "Medium",
    tierLabel: "Medium (3 Businesses · 10 Staff)",
    monthly_price_inr: 499,
    max_branches: 3,
    max_staff: 10,
    daily_message_limit: 500,
    features: [
      "Up to 3 Businesses · up to 10 Staff members",
      "Expiry alert centre & clearance",
      "Salon & Car Wash modules + MSG91 Campaigns",
    ],
    is_active: true,
  },
  {
    code: "premium",
    name: "Premium",
    tierLabel: "Premium (5–10 Businesses · 20–30 Staff)",
    monthly_price_inr: 999,
    max_branches: 10,
    max_staff: 30,
    daily_message_limit: 2000,
    features: [
      "5–10 Businesses · 20–30 Staff members",
      "Gym & Medical Store modules",
      "AI Business Assistant & priority support",
    ],
    is_active: true,
  },
];

export function getSubscriptionPlanLimits(planCode: string | null | undefined): {
  displayName: string;
  tierLabel: string;
  maxBusinesses: number;
  maxStaff: number;
} {
  switch ((planCode ?? "").toLowerCase()) {
    case "growth":
    case "medium":
      return {
        displayName: "Medium",
        tierLabel: "Medium (3 Businesses · 10 Staff)",
        maxBusinesses: 3,
        maxStaff: 10,
      };
    case "premium":
      return {
        displayName: "Premium",
        tierLabel: "Premium (5–10 Businesses · 20–30 Staff)",
        maxBusinesses: 10,
        maxStaff: 30,
      };
    default:
      return {
        displayName: "Basic",
        tierLabel: "Basic (1 Business · 3 Staff)",
        maxBusinesses: 1,
        maxStaff: 3,
      };
  }
}

export interface OwnerPlanQuotaSummary {
  planCode: "starter" | "growth" | "premium";
  displayName: "Basic" | "Medium" | "Premium";
  tierLabel: string;
  hasActiveMembership: boolean;
  maxBusinesses: number;
  maxStaff: number;
  businessCount: number;
  totalStaffCount: number;
  remainingBusinesses: number;
  remainingStaff: number;
  canAddBusiness: boolean;
  canAddStaff: boolean;
  activeEndsAt: string | null;
}

function getPlanRank(planCode: string | null | undefined): number {
  switch ((planCode ?? "").toLowerCase()) {
    case "premium":
      return 3;
    case "growth":
    case "medium":
      return 2;
    default:
      return 1;
  }
}

export function resolveOwnerPlanQuotas(params: {
  subscriptions: ReadonlyArray<{
    plan_code?: string | null;
    plan_name?: string | null;
    status: string;
    ends_at: string | null;
  }>;
  businessCount: number;
  totalStaffCount: number;
  isSuperAdmin?: boolean;
  now?: Date;
}): OwnerPlanQuotaSummary {
  const now = params.now ?? new Date();
  const activeSubs = params.subscriptions.filter((s) => {
    if (s.status !== "active" || !s.ends_at) return false;
    return new Date(s.ends_at).getTime() > now.getTime();
  });

  // Choose highest active plan tier across all owned businesses
  const topActive = activeSubs
    .slice()
    .sort((a, b) => getPlanRank(b.plan_code) - getPlanRank(a.plan_code))[0];

  const isSuperAdmin = Boolean(params.isSuperAdmin);
  const rawCode = (topActive?.plan_code ?? "starter").toLowerCase();
  const planCode: "starter" | "growth" | "premium" = isSuperAdmin
    ? "premium"
    : rawCode === "premium"
      ? "premium"
      : rawCode === "growth" || rawCode === "medium"
        ? "growth"
        : "starter";

  const limits = getSubscriptionPlanLimits(planCode);
  const maxBusinesses = isSuperAdmin ? 999 : limits.maxBusinesses;
  const maxStaff = isSuperAdmin ? 999 : limits.maxStaff;
  const hasActiveMembership = isSuperAdmin || Boolean(topActive);

  const remainingBusinesses = Math.max(0, maxBusinesses - params.businessCount);
  const remainingStaff = Math.max(0, maxStaff - params.totalStaffCount);

  return {
    planCode,
    displayName: limits.displayName as "Basic" | "Medium" | "Premium",
    tierLabel: isSuperAdmin ? "Super Admin (Unlimited)" : limits.tierLabel,
    hasActiveMembership,
    maxBusinesses,
    maxStaff,
    businessCount: params.businessCount,
    totalStaffCount: params.totalStaffCount,
    remainingBusinesses,
    remainingStaff,
    canAddBusiness: isSuperAdmin || (hasActiveMembership && remainingBusinesses > 0),
    canAddStaff: isSuperAdmin || remainingStaff > 0,
    activeEndsAt: topActive?.ends_at ?? null,
  };
}

export function isMembershipActive(
  subscriptions: ReadonlyArray<{ status: string; ends_at: string | null }>,
  now: Date = new Date()
): boolean {
  return subscriptions.some((s) => {
    if (s.status !== "active" || !s.ends_at) return false;
    return new Date(s.ends_at).getTime() > now.getTime();
  });
}

export function computeSubscriptionAmountInr(
  monthlyPriceInr: number,
  billingCycle: "monthly" | "yearly"
): number {
  const base = Math.max(0, Number(monthlyPriceInr) || 0);
  return billingCycle === "yearly" ? base * 10 : base;
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(
      Buffer.from(a, "utf8"),
      Buffer.from(b, "utf8")
    );
  } catch {
    return false;
  }
}

export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  secret: string;
}): boolean {
  if (!params.secret) return false;
  const expected = crypto
    .createHmac("sha256", params.secret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest("hex");
  return timingSafeHexEqual(expected, params.signature.trim());
}

export function verifyRazorpayWebhookSignature(params: {
  rawBody: string;
  signature: string;
  webhookSecret: string;
}): boolean {
  if (!params.webhookSecret || !params.signature) return false;
  const expected = crypto
    .createHmac("sha256", params.webhookSecret)
    .update(params.rawBody)
    .digest("hex");
  return timingSafeHexEqual(expected, params.signature.trim());
}

export function computePlatformSubscriptionMetrics(params: {
  subscriptions: ReadonlyArray<{
    status: string;
    amount_inr: number;
    billing_cycle: string;
  }>;
  invoices: ReadonlyArray<{
    status: string;
    amount_inr: number;
  }>;
}) {
  let activePaidSubscriptions = 0;
  let pilotSubscriptions = 0;
  let monthlyRecurringRevenueInr = 0;

  for (const s of params.subscriptions) {
    if (s.status === "pilot") {
      pilotSubscriptions += 1;
    } else if (s.status === "active") {
      activePaidSubscriptions += 1;
      const amt = Number(s.amount_inr) || 0;
      monthlyRecurringRevenueInr +=
        s.billing_cycle === "yearly" ? amt / 12 : amt;
    }
  }

  let collectedRevenueInr = 0;
  let failedPaymentsCount = 0;

  for (const inv of params.invoices) {
    if (inv.status === "paid") {
      collectedRevenueInr += Number(inv.amount_inr) || 0;
    } else if (inv.status === "failed") {
      failedPaymentsCount += 1;
    }
  }

  return {
    activePaidSubscriptions,
    pilotSubscriptions,
    monthlyRecurringRevenueInr:
      Math.round(monthlyRecurringRevenueInr * 100) / 100,
    collectedRevenueInr: Math.round(collectedRevenueInr * 100) / 100,
    failedPaymentsCount,
  };
}

export interface MembershipCountdown {
  state: "active" | "pending_verification" | "expired" | "pilot";
  planName: string;
  label: string;
  detail: string;
  monthsRemaining: number;
  daysRemaining: number;
  totalDaysLeft: number;
  expiresAtIso: string | null;
}

export function computeMembershipCountdown(params: {
  subscriptions: ReadonlyArray<{
    plan_name: string;
    status: string;
    ends_at: string | null;
  }>;
  pilotMode: boolean;
  now?: Date;
}): MembershipCountdown {
  const now = params.now ?? new Date();
  const active = params.subscriptions.find((s) => s.status === "active");
  const pending = params.subscriptions.find((s) => s.status === "pending");

  if (active && active.ends_at) {
    const endMs = new Date(active.ends_at).getTime();
    const diffMs = endMs - now.getTime();
    if (diffMs > 0) {
      const totalDaysLeft = Math.max(
        1,
        Math.ceil(diffMs / (24 * 60 * 60 * 1000))
      );
      const monthsRemaining = Math.floor(totalDaysLeft / 30);
      const daysRemaining = totalDaysLeft % 30;
      const parts: string[] = [];
      if (monthsRemaining > 0) {
        parts.push(
          `${monthsRemaining} ${monthsRemaining === 1 ? "month" : "months"}`
        );
      }
      parts.push(`${daysRemaining} ${daysRemaining === 1 ? "day" : "days"}`);

      return {
        state: "active",
        planName: active.plan_name,
        label: `${parts.join(", ")} remaining`,
        detail: `Expires on ${new Date(active.ends_at).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })}`,
        monthsRemaining,
        daysRemaining,
        totalDaysLeft,
        expiresAtIso: active.ends_at,
      };
    }

    return {
      state: "expired",
      planName: active.plan_name,
      label: "Membership expired",
      detail: "Renew via Super Admin UPI QR in Subscription Billing.",
      monthsRemaining: 0,
      daysRemaining: 0,
      totalDaysLeft: 0,
      expiresAtIso: active.ends_at,
    };
  }

  if (pending) {
    return {
      state: "pending_verification",
      planName: pending.plan_name,
      label: "Verification pending (up to 24 hrs)",
      detail:
        "Your dashboard & paid membership will be visible within 24 hours after paying the subscription and Super Admin approval.",
      monthsRemaining: 0,
      daysRemaining: 0,
      totalDaysLeft: 0,
      expiresAtIso: null,
    };
  }

  if (!params.pilotMode) {
    return {
      state: "expired",
      planName: "No Active Plan",
      label: "Membership inactive",
      detail: "Choose a plan and pay via Super Admin UPI QR to activate.",
      monthsRemaining: 0,
      daysRemaining: 0,
      totalDaysLeft: 0,
      expiresAtIso: null,
    };
  }

  return {
    state: "pilot",
    planName: "Free Pilot",
    label: "Free Pilot Active",
    detail: "Upgrade anytime via Super Admin UPI QR in Subscription Billing.",
    monthsRemaining: 0,
    daysRemaining: 0,
    totalDaysLeft: 0,
    expiresAtIso: null,
  };
}
