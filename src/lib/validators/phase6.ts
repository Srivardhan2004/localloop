import { z } from "zod";
import { normalizeIndianPhone } from "../auth/phone.ts";

const requiredPhone = z
  .string()
  .trim()
  .transform((val) => normalizeIndianPhone(val))
  .refine((val): val is string => val !== null, {
    message: "Enter a valid 10-digit Indian mobile number.",
  });

const optionalDate = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine((val) => val === null || /^\d{4}-\d{2}-\d{2}$/.test(val), {
    message: "Date must be in YYYY-MM-DD format.",
  });

export const upsertCrmCustomerSchema = z.object({
  fullName: z.string().trim().min(2, "Customer name is required.").max(100),
  phone: requiredPhone,
  email: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
      message: "Enter a valid email address.",
    }),
  birthday: optionalDate,
  notes: z.string().trim().max(300).optional().default(""),
  marketingConsent: z.boolean().default(false),
  whatsappConsent: z.boolean().default(false),
  smsConsent: z.boolean().default(false),
  emailConsent: z.boolean().default(false),
});

export const updateCrmCustomerSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  email: z
    .string()
    .trim()
    .optional()
    .refine((v) => v === undefined || v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
      message: "Enter a valid email address.",
    }),
  birthday: optionalDate.optional(),
  notes: z.string().trim().max(300).optional(),
  marketingConsent: z.boolean().optional(),
  whatsappConsent: z.boolean().optional(),
  smsConsent: z.boolean().optional(),
  emailConsent: z.boolean().optional(),
});

export const customerPortalLinkUpdateSchema = z.object({
  linkId: z.string().uuid("Valid link ID is required."),
  marketingConsent: z.boolean().optional(),
  whatsappConsent: z.boolean().optional(),
  smsConsent: z.boolean().optional(),
  emailConsent: z.boolean().optional(),
  isFavourite: z.boolean().optional(),
});
