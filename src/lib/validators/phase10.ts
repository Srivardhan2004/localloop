import { z } from "zod";

export const adminCustomerActionSchema = z.object({
  customerId: z.string().uuid("Valid customer ID is required."),
  action: z.enum(["suspend", "reactivate"]),
  reason: z.string().trim().max(300).optional().default(""),
});

export const createSupportTicketSchema = z.object({
  businessId: z.string().uuid().optional().nullable(),
  subject: z.string().trim().min(3, "Subject must be at least 3 characters.").max(140),
  description: z
    .string()
    .trim()
    .min(5, "Description must be at least 5 characters.")
    .max(1500),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
});

export const updateSupportTicketSchema = z.object({
  ticketId: z.string().uuid("Valid ticket ID is required."),
  status: z.enum(["open", "in_review", "resolved", "closed"]),
  adminNotes: z.string().trim().max(1000).optional().default(""),
});

export const updatePilotSettingsSchema = z.object({
  pilotEnabled: z.boolean(),
  autoApproveBusinesses: z.boolean(),
  defaultDailyMessageLimit: z.coerce.number().int().min(10).max(10000),
  requireAdminApproval: z.boolean(),
});

export const createPlatformReleaseSchema = z.object({
  mode: z.literal("log_release"),
  version: z.string().trim().min(2, "Version tag is required (e.g. v1.2.0).").max(32),
  title: z.string().trim().min(3, "Release title is required.").max(140),
  notes: z.string().trim().min(5, "Release summary notes are required.").max(1000),
  commitRef: z.string().trim().max(64).optional().default(""),
});
