import { z } from "zod";
import { isValidQrImageDataUrl, isValidUpiId } from "../sales/upi.ts";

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

export const saveAdminSubscriptionUpiSchema = z.object({
  action: z.literal("save_admin_upi"),
  upiId: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine((v) => !v || isValidUpiId(v), "Enter a valid UPI ID (e.g. name@okaxis)."),
  payeeName: z.string().trim().min(2).max(80).default("LocalLoop Platform"),
  qrImage: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine(
      (v) => isValidQrImageDataUrl(v),
      "QR image must be a valid PNG, JPG, or WEBP under 300 KB."
    ),
});

export const submitOwnerUpiSubscriptionSchema = z.object({
  action: z.literal("submit_upi_payment"),
  planCode: z.enum(["starter", "growth", "premium"]),
  billingCycle: z.enum(["monthly", "yearly"]).default("monthly"),
  utrReference: z
    .string()
    .trim()
    .min(6, "Enter a valid UPI UTR / transaction reference (min 6 characters).")
    .max(64),
});

export const reviewUpiSubscriptionSchema = z.object({
  action: z.enum(["approve_upi_payment", "reject_upi_payment"]),
  subscriptionId: z.string().uuid("Valid subscription ID is required."),
  reason: z.string().trim().max(300).optional().default(""),
});
