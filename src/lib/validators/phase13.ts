import { z } from "zod";

export const createRazorpayOrderSchema = z.object({
  action: z.literal("create_order"),
  planCode: z.enum(["starter", "growth", "premium"]),
  billingCycle: z.enum(["monthly", "yearly"]).default("monthly"),
});

export const verifyRazorpayPaymentSchema = z.object({
  action: z.literal("verify_payment"),
  planCode: z.enum(["starter", "growth", "premium"]),
  billingCycle: z.enum(["monthly", "yearly"]).default("monthly"),
  razorpayOrderId: z.string().trim().min(6),
  razorpayPaymentId: z.string().trim().min(6),
  razorpaySignature: z.string().trim().min(16),
});

export const cancelSubscriptionSchema = z.object({
  action: z.literal("cancel_subscription"),
  subscriptionId: z.string().uuid(),
});

export const adminUpdatePlanSchema = z.object({
  action: z.literal("update_plan"),
  planCode: z.enum(["starter", "growth", "premium"]),
  name: z.string().trim().min(2).max(60),
  monthlyPriceInr: z.coerce.number().min(0).max(100000),
  maxBranches: z.coerce.number().int().min(1).max(500),
  dailyMessageLimit: z.coerce.number().int().min(10).max(50000),
  isActive: z.boolean(),
});

export const adminAssignSubscriptionSchema = z.object({
  action: z.literal("admin_assign"),
  businessId: z.string().uuid(),
  planCode: z.enum(["pilot", "starter", "growth", "premium"]),
  status: z.enum(["pilot", "active", "past_due", "cancelled", "expired"]),
  durationDays: z.coerce.number().int().min(1).max(1825).default(30),
});
