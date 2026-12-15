import { z } from "zod";
import { normalizeIndianPhone } from "../auth/phone.ts";

const phoneSchema = z
  .string()
  .trim()
  .transform((val) => normalizeIndianPhone(val))
  .refine((val): val is string => Boolean(val), {
    message: "Enter a valid 10-digit Indian mobile number.",
  });

export const createGymPlanSchema = z.object({
  name: z.string().trim().min(2, "Plan name must be at least 2 characters.").max(100),
  durationType: z.enum(["monthly", "quarterly", "yearly", "custom"]),
  durationDays: z.coerce.number().int().min(1).max(1825),
  price: z.coerce.number().min(0).max(500000),
  referralBonusDays: z.coerce.number().int().min(0).max(90).default(7),
});

export const enrollGymMemberSchema = z.object({
  memberName: z.string().trim().min(2, "Member name is required.").max(100),
  memberPhone: phoneSchema,
  planId: z.string().uuid().optional().nullable(),
  planName: z.string().trim().min(2).max(100),
  durationType: z.enum(["monthly", "quarterly", "yearly", "custom"]).default("monthly"),
  durationDays: z.coerce.number().int().min(1).max(1825).default(30),
  amountPaid: z.coerce.number().min(0).max(500000),
  paymentMethod: z.enum(["cash", "upi", "card", "other"]).default("upi"),
  trainerEmployeeId: z.string().uuid().optional().nullable(),
  trainerName: z.string().trim().max(100).optional().nullable(),
  referredByPhone: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((val) => {
      if (!val) return null;
      return normalizeIndianPhone(val) ?? "INVALID";
    })
    .refine((val) => val !== "INVALID", {
      message: "Referrer mobile number must be a valid 10-digit Indian mobile.",
    }),
  referralBonusDays: z.coerce.number().int().min(0).max(90).default(7),
  notes: z.string().trim().max(300).optional().nullable(),
});

export const checkInGymMemberSchema = z.object({
  membershipId: z.string().uuid("Valid membership ID is required."),
  notes: z.string().trim().max(200).optional().nullable(),
});

export const scheduleClassEnum = z.enum([
  "OTC",
  "Schedule H",
  "Schedule H1",
  "Schedule X",
  "Restricted",
]);

export const createMedicineSchema = z.object({
  name: z.string().trim().min(2, "Medicine name is required.").max(120),
  manufacturer: z.string().trim().min(2, "Manufacturer name is required.").max(120),
  compositionGeneric: z.string().trim().max(160).optional().nullable(),
  batchNumber: z.string().trim().min(1, "Batch number is required for medicines.").max(60),
  expiryDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Expiry date must be YYYY-MM-DD."),
  purchaseCost: z.coerce.number().min(0).max(500000),
  mrp: z.coerce.number().min(0).max(500000),
  sellingPrice: z.coerce.number().min(0).max(500000),
  qty: z.coerce.number().min(0).max(100000),
  scheduleClass: scheduleClassEnum.default("OTC"),
  prescriptionRequired: z.boolean().default(false),
  saleRestricted: z.boolean().default(false),
  storageInstructions: z.string().trim().max(200).optional().nullable(),
});

export const toggleMedicineRecallSchema = z.object({
  medicineId: z.string().uuid("Valid medicine metadata ID is required."),
  isRecalled: z.boolean(),
  recallReason: z.string().trim().max(250).optional().default(""),
});
