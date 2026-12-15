import crypto from "node:crypto";

export interface PlanDefinition {
  code: "starter" | "growth" | "premium";
  name: string;
  monthly_price_inr: number;
  max_branches: number;
  daily_message_limit: number;
  features: string[];
  is_active: boolean;
}

export const DEFAULT_SUBSCRIPTION_PLANS: PlanDefinition[] = [
  {
    code: "starter",
    name: "Starter",
    monthly_price_inr: 299,
    max_branches: 1,
    daily_message_limit: 250,
    features: [
      "Core inventory & POS billing",
      "Customer CRM & consent tracking",
      "Digital QR loyalty card",
    ],
    is_active: true,
  },
  {
    code: "growth",
    name: "Growth",
    monthly_price_inr: 499,
    max_branches: 3,
    daily_message_limit: 500,
    features: [
      "Everything in Starter",
      "Expiry alert centre & clearance",
      "Salon & Car Wash modules",
      "WhatsApp/In-App campaigns",
    ],
    is_active: true,
  },
  {
    code: "premium",
    name: "Premium",
    monthly_price_inr: 999,
    max_branches: 10,
    daily_message_limit: 2000,
    features: [
      "Everything in Growth",
      "Gym & Medical Store modules",
      "AI Business Assistant",
      "Multi-branch analytics & priority support",
    ],
    is_active: true,
  },
];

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
