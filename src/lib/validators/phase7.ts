import { z } from "zod";

const optionalIsoDate = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine((val) => val === null || /^\d{4}-\d{2}-\d{2}$/.test(val), {
    message: "Date must be in YYYY-MM-DD format.",
  });

export const upsertLoyaltyProgramSchema = z.object({
  name: z.string().trim().min(2, "Program name is required.").max(100),
  programType: z.enum(["visit_based", "points_based", "spend_milestone"]),
  visitsRequired: z.coerce.number().int().min(1).max(100).default(10),
  pointsPer100: z.coerce.number().min(0).max(100).default(1),
  pointsToRedeem: z.coerce.number().int().min(1).max(10000).default(10),
  spendMilestoneAmount: z.coerce.number().min(0).max(1000000).default(2000),
  minSpendPerVisit: z.coerce.number().min(0).max(100000).default(50),
  rewardType: z.enum([
    "free_service",
    "free_product",
    "percentage_discount",
    "fixed_discount",
  ]),
  rewardTitle: z.string().trim().min(2, "Reward title is required.").max(120),
  rewardValue: z.coerce.number().min(0).max(100000).default(0),
  rewardExpiryDays: z.coerce
    .number()
    .int()
    .min(1)
    .max(365)
    .nullable()
    .optional(),
  isActive: z.boolean().default(true),
});

export const createCouponSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3, "Coupon code must be at least 3 characters.")
    .max(24)
    .transform((v) => v.toUpperCase().replace(/[^A-Z0-9_-]/g, "")),
  title: z.string().trim().min(2, "Coupon title is required.").max(100),
  description: z.string().trim().max(250).optional().default(""),
  discountType: z.enum(["percentage", "fixed"]),
  discountValue: z.coerce.number().positive("Discount value must be > 0."),
  minOrderAmount: z.coerce.number().min(0).default(0),
  maxDiscountAmount: z.coerce.number().positive().nullable().optional(),
  maxRedemptions: z.coerce.number().int().min(1).nullable().optional(),
  perCustomerLimit: z.coerce.number().int().min(1).max(50).default(1),
  validFrom: optionalIsoDate,
  validUntil: optionalIsoDate,
});

export const qrScanActionSchema = z.object({
  qrInput: z.string().trim().min(4, "Scan QR token or enter card code."),
  action: z.enum(["lookup", "credit_visit", "redeem_reward"]),
  rewardId: z.string().uuid().optional(),
  notes: z.string().trim().max(200).optional().default(""),
});

export const validateCouponSchema = z.object({
  code: z.string().trim().min(2),
  subtotal: z.coerce.number().min(0),
  customerPhone: z.string().trim().optional().default(""),
});
