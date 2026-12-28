import { z } from "zod";
import { normalizeIndianPhone } from "../auth/phone.ts";

export const VENDOR_WA_MODES = [
  "platform_bridge",
  "vendor_linked",
  "vendor_cloud_api",
] as const;

export type VendorWhatsAppMode = (typeof VENDOR_WA_MODES)[number];

export type WhatsAppDeliveryStatus =
  | "queued"
  | "sent"
  | "delivered"
  | "failed"
  | "skipped_no_consent";

export interface VendorWhatsAppConfig {
  businessId: string;
  mode: VendorWhatsAppMode;
  vendorPhoneE164: string;
  cloudPhoneNumberId: string;
  cloudAccessToken: string;
  cloudTemplateName: string;
  cloudTemplateLang: string;
  autoSendReceipts: boolean;
  requireCustomerConsent: boolean;
  connectionStatus: "connected" | "disconnected" | "pending";
  connectedJid: string | null;
  updatedAt: string;
}

export interface WhatsAppDeliveryLog {
  id: string;
  businessId: string;
  billId: string;
  customerName: string;
  customerPhoneE164: string;
  modeUsed: VendorWhatsAppMode;
  status: WhatsAppDeliveryStatus;
  providerNote: string;
  createdAt: string;
}

export const updateVendorWhatsAppSchema = z.object({
  mode: z.enum(VENDOR_WA_MODES),
  vendorPhoneE164: z
    .string()
    .trim()
    .optional()
    .default("")
    .transform((v) => (v ? normalizeIndianPhone(v) ?? "" : "")),
  cloudPhoneNumberId: z.string().trim().max(80).optional().default(""),
  cloudAccessToken: z.string().trim().max(500).optional().default(""),
  cloudTemplateName: z.string().trim().max(100).optional().default(""),
  cloudTemplateLang: z.string().trim().max(20).optional().default("en_US"),
  autoSendReceipts: z.boolean().optional().default(true),
  requireCustomerConsent: z.boolean().optional().default(false),
});

export const sendInvoiceRequestSchema = z.object({
  vendorId: z.string().uuid("Valid vendorId UUID is required."),
  billId: z.string().trim().min(1, "billId is required.").max(120),
  customer: z.object({
    name: z.string().trim().max(100).optional().default("Customer"),
    phone: z
      .string()
      .trim()
      .transform((v, ctx) => {
        const norm = normalizeIndianPhone(v);
        if (!norm) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Valid 10-digit customer phone is required.",
          });
          return z.NEVER;
        }
        return norm;
      }),
  }),
  invoiceUrl: z.string().trim().url("Valid invoiceUrl is required."),
  summaryText: z.string().trim().max(1200).optional(),
  consentGranted: z.boolean().optional().default(true),
  forceResend: z.boolean().optional().default(false),
});

export function defaultVendorWhatsAppConfig(
  businessId: string
): VendorWhatsAppConfig {
  return {
    businessId,
    mode: "platform_bridge",
    vendorPhoneE164: "",
    cloudPhoneNumberId: "",
    cloudAccessToken: "",
    cloudTemplateName: "",
    cloudTemplateLang: "en_US",
    autoSendReceipts: true,
    requireCustomerConsent: false,
    connectionStatus: "disconnected",
    connectedJid: null,
    updatedAt: new Date(0).toISOString(),
  };
}

export function vendorWaConfigSettingKey(businessId: string): string {
  return `vendor_whatsapp_config:${businessId}`;
}

export function vendorWaLogsSettingKey(businessId: string): string {
  return `vendor_whatsapp_logs:${businessId}`;
}

export function isDuplicateBillDispatch(
  logs: readonly WhatsAppDeliveryLog[],
  businessId: string,
  billId: string
): boolean {
  return logs.some(
    (entry) =>
      entry.businessId === businessId &&
      entry.billId === billId &&
      (entry.status === "queued" ||
        entry.status === "sent" ||
        entry.status === "delivered")
  );
}

export function maskSecretToken(token: string): string {
  const clean = token.trim();
  if (!clean) return "";
  if (clean.length <= 8) return "••••••••";
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}
