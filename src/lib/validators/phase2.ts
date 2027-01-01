import { z } from "zod";
import { normalizeIndianPhone } from "../auth/phone.ts";
import { isValidQrImageDataUrl, isValidUpiId } from "../sales/upi.ts";

const optionalNormalizedPhone = z
  .string()
  .trim()
  .optional()
  .default("")
  .transform((val) => {
    if (!val) return "";
    return normalizeIndianPhone(val) ?? "__INVALID__";
  })
  .refine((val) => val !== "__INVALID__", {
    message: "Enter a valid 10-digit Indian mobile number.",
  });

const requiredNormalizedPhone = z
  .string()
  .trim()
  .transform((val) => normalizeIndianPhone(val))
  .refine((val): val is string => val !== null, {
    message: "Enter a valid 10-digit Indian mobile number.",
  });

export const operatingDaySchema = z.object({
  open: z.string().trim().max(10),
  close: z.string().trim().max(10),
  closed: z.boolean(),
});

export const updateBusinessProfileSchema = z.object({
  name: z.string().trim().min(2, "Business name must be at least 2 characters.").max(120),
  description: z.string().trim().max(500).optional().default(""),
  phone: requiredNormalizedPhone,
  city: z.string().trim().min(2, "City is required.").max(80),
  state: z.string().trim().max(80).optional().default(""),
  pincode: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{6}$/.test(v), {
      message: "Pincode must be 6 digits.",
    })
    .optional()
    .default(""),
  address: z.string().trim().max(250).optional().default(""),
  operatingHours: z.record(z.string(), operatingDaySchema).optional(),
  taxEnabled: z.boolean().optional(),
  loyaltyEnabled: z.boolean().optional(),
  upiId: z
    .string()
    .trim()
    .max(100)
    .optional()
    .default("")
    .refine((v) => v === "" || isValidUpiId(v), {
      message: "Enter a valid UPI ID (e.g., yourshop@okaxis or 9876543210@ybl).",
    }),
  upiQrImage: z
    .string()
    .optional()
    .refine((v) => v === undefined || isValidQrImageDataUrl(v), {
      message: "Custom QR image must be a PNG, JPG, or WEBP under 300 KB.",
    }),
  customReceiptNote: z.string().trim().max(400).optional(),
  enabledModules: z.record(z.string(), z.boolean()).optional(),
});

export const updateBusinessUpiSchema = z.object({
  upiId: z
    .string()
    .trim()
    .refine((v) => isValidUpiId(v), {
      message: "Enter a valid UPI ID (e.g., yourshop@okaxis or 9876543210@ybl).",
    }),
});

export const createBranchSchema = z.object({
  name: z.string().trim().min(2, "Branch name must be at least 2 characters.").max(80),
  address: z.string().trim().max(250).optional().default(""),
  phone: optionalNormalizedPhone,
  isPrimary: z.boolean().optional().default(false),
});

export const updateBranchSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  address: z.string().trim().max(250).optional(),
  phone: optionalNormalizedPhone.optional(),
  isPrimary: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const employeePermissionsSchema = z.object({
  can_bill: z.boolean(),
  can_scan_qr: z.boolean(),
  can_register_customers: z.boolean(),
  can_manage_appointments: z.boolean(),
  can_manage_inventory: z.boolean(),
  can_view_cost_price: z.boolean(),
  can_view_reports: z.boolean(),
});

export const inviteEmployeeSchema = z.object({
  fullName: z.string().trim().min(2, "Employee full name is required.").max(100),
  email: z.string().trim().email("Enter a valid email address.").toLowerCase(),
  phone: requiredNormalizedPhone,
  password: z
    .string()
    .min(8, "Initial password must be at least 8 characters.")
    .max(72),
  roleTitle: z.string().trim().min(2, "Role title is required.").max(60),
  branchId: z.string().uuid().nullable().optional(),
  permissions: employeePermissionsSchema,
});

export const updateEmployeeSchema = z.object({
  roleTitle: z.string().trim().min(2).max(60).optional(),
  branchId: z.string().uuid().nullable().optional(),
  status: z.enum(["invited", "active", "disabled"]).optional(),
  accessAction: z
    .enum(["activate", "temp_disable", "block", "unblock"])
    .optional(),
  blockReason: z.string().trim().max(200).optional(),
  permissions: employeePermissionsSchema.optional(),
});

export const adminBusinessDecisionSchema = z.object({
  action: z.enum(["approve", "reject", "suspend", "reactivate"]),
  reason: z.string().trim().max(300).optional().default(""),
});
