import { z } from "zod";
import { normalizeIndianPhone } from "../auth/phone.ts";

const normalizedPhoneSchema = z
  .string()
  .trim()
  .transform((val) => normalizeIndianPhone(val))
  .refine((val): val is string => val !== null, {
    message: "Enter a valid 10-digit Indian mobile number (e.g. 9876543210).",
  });

const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6,8}$/, "Enter the 6 to 8-digit verification code.");

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, "Enter your registered email address or 10-digit mobile number."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

export const sendSignupOtpSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email("Enter a valid email address.")
      .toLowerCase()
      .optional(),
    phone: normalizedPhoneSchema.optional(),
    channel: z.enum(["email", "sms"]).default("email"),
  })
  .refine(
    (d) => (d.channel === "email" ? Boolean(d.email) : Boolean(d.phone)),
    {
      message: "Provide a valid email (for Email OTP) or 10-digit mobile (for SMS OTP).",
    }
  );

export const forgotPasswordSendSchema = z.object({
  action: z.literal("send"),
  identifier: z
    .string()
    .trim()
    .min(3, "Enter your registered email address or 10-digit mobile number."),
  channel: z.enum(["email", "sms"]).default("email"),
});

export const forgotPasswordResetSchema = z.object({
  action: z.literal("reset"),
  identifier: z
    .string()
    .trim()
    .min(3, "Enter your registered email address or 10-digit mobile number."),
  channel: z.enum(["email", "sms"]).default("email"),
  otp: otpCodeSchema,
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters.")
    .max(72, "Password must be 72 characters or fewer."),
});

export const customerRegisterSchema = z.object({
  accountType: z.literal("customer"),
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters."),
  phone: normalizedPhoneSchema,
  email: z.string().trim().email("Enter a valid email address.").toLowerCase(),
  otpChannel: z.enum(["email", "sms"]).default("email"),
  otp: otpCodeSchema,
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(72, "Password must be 72 characters or fewer."),
  marketingOptIn: z.boolean().default(false),
});

export const businessOwnerRegisterSchema = z.object({
  accountType: z.literal("business_owner"),
  fullName: z.string().trim().min(2, "Owner full name must be at least 2 characters."),
  phone: normalizedPhoneSchema,
  email: z.string().trim().email("Enter a valid email address.").toLowerCase(),
  otpChannel: z.enum(["email", "sms"]).default("email"),
  otp: otpCodeSchema,
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(72, "Password must be 72 characters or fewer."),
  businessName: z
    .string()
    .trim()
    .min(2, "Business name must be at least 2 characters."),
  categorySlug: z.string().trim().min(2, "Select a business category."),
  city: z.string().trim().min(2, "Enter your city or town (e.g. Korutla)."),
  address: z.string().trim().max(250).optional().default(""),
  description: z.string().trim().max(500).optional().default(""),
  branchCount: z.coerce.number().int().min(1).max(100).default(1),
});

export const unifiedUserRegisterSchema = z.object({
  accountType: z.literal("user"),
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters."),
  phone: normalizedPhoneSchema,
  email: z.string().trim().email("Enter a valid email address.").toLowerCase(),
  otpChannel: z.enum(["email", "sms"]).default("sms"),
  otp: otpCodeSchema,
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(72, "Password must be 72 characters or fewer."),
  marketingOptIn: z.boolean().default(false),
});

export const registerSchema = z.discriminatedUnion("accountType", [
  unifiedUserRegisterSchema,
  customerRegisterSchema,
  businessOwnerRegisterSchema,
]);

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
