import { z } from "zod";
import { normalizeIndianPhone } from "../auth/phone.ts";

export const CUSTOM_REQUEST_STATUSES = [
  "new",
  "in_review",
  "implementing",
  "live",
  "closed",
] as const;

export type CustomRequestStatus = (typeof CUSTOM_REQUEST_STATUSES)[number];

export interface CustomChecklistItem {
  id: string;
  title: string;
  done: boolean;
}

export interface CustomBusinessRequest {
  id: string;
  requesterUserId: string;
  ownerName: string;
  businessName: string;
  businessCategory: string;
  phone: string;
  email: string;
  city: string;
  branchesNeeded: number;
  staffNeeded: number;
  requestedModules: string[];
  message: string;
  status: CustomRequestStatus;
  adminReply: string;
  adminNotes: string;
  businessDossier: string;
  implementationChecklist: CustomChecklistItem[];
  linkedBusinessId: string | null;
  linkedBusinessName: string | null;
  createdAt: string;
  updatedAt: string;
}

export const CUSTOM_MODULE_OPTIONS = [
  { key: "inventory", label: "Inventory & Stock" },
  { key: "expiry", label: "Expiry & Batch Tracking" },
  { key: "pos", label: "POS & Custom UPI QR" },
  { key: "crm", label: "Customer CRM" },
  { key: "loyalty", label: "Loyalty QR & Coupons" },
  { key: "purchases", label: "Purchases & Suppliers" },
  { key: "expenses", label: "Expenses & Profit" },
  { key: "services", label: "Salon / Car Wash Services" },
  { key: "gym", label: "Gym Memberships" },
  { key: "medical", label: "Medical / Rx Alerts" },
  { key: "campaigns", label: "SMS & WhatsApp Offers" },
] as const;

export const createCustomBusinessRequestSchema = z.object({
  ownerName: z.string().trim().min(2, "Your name is required.").max(100),
  businessName: z
    .string()
    .trim()
    .min(2, "Business / Shop name is required.")
    .max(120),
  businessCategory: z.string().trim().min(2).max(60).default("custom"),
  phone: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const n = normalizeIndianPhone(v);
      if (!n) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Enter a valid 10-digit Indian mobile number.",
        });
        return z.NEVER;
      }
      return n;
    }),
  email: z.string().trim().email("Enter a valid email.").optional().or(z.literal("")).default(""),
  city: z.string().trim().min(2, "City / Town is required.").max(80),
  branchesNeeded: z.coerce.number().int().min(1).max(100).default(1),
  staffNeeded: z.coerce.number().int().min(1).max(200).default(5),
  requestedModules: z.array(z.string().trim()).max(20).optional().default([]),
  message: z
    .string()
    .trim()
    .min(5, "Tell us briefly what custom setup or dashboard you need.")
    .max(1500),
});

export const adminUpdateCustomRequestSchema = z.object({
  id: z.string().trim().min(4),
  action: z
    .enum(["update", "create_business", "apply_modules"])
    .optional()
    .default("update"),
  status: z.enum(CUSTOM_REQUEST_STATUSES).optional(),
  adminReply: z.string().trim().max(1500).optional(),
  adminNotes: z.string().trim().max(4000).optional(),
  businessDossier: z.string().trim().max(4000).optional(),
  linkedBusinessId: z.string().uuid().nullable().optional(),
  requestedModules: z.array(z.string().trim()).max(20).optional(),
  implementationChecklist: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        title: z.string().trim().min(1).max(200),
        done: z.boolean(),
      })
    )
    .max(30)
    .optional(),
});

export function parseCustomRequestsSetting(
  raw: unknown
): CustomBusinessRequest[] {
  if (
    raw &&
    typeof raw === "object" &&
    Array.isArray((raw as { requests?: unknown[] }).requests)
  ) {
    return (raw as { requests: CustomBusinessRequest[] }).requests;
  }
  return [];
}

export function sortCustomRequestsNewestFirst(
  list: CustomBusinessRequest[]
): CustomBusinessRequest[] {
  return [...list].sort(
    (a, b) =>
      new Date(b.updatedAt || b.createdAt).getTime() -
      new Date(a.updatedAt || a.createdAt).getTime()
  );
}
