import { z } from "zod";
import { normalizeIndianPhone } from "../auth/phone.ts";

const optionalCustomerPhone = z
  .string()
  .trim()
  .optional()
  .default("")
  .transform((val) => {
    if (!val) return "";
    return normalizeIndianPhone(val) ?? "__INVALID__";
  })
  .refine((val) => val !== "__INVALID__", {
    message: "Enter a valid 10-digit Indian customer mobile number.",
  });

export const saleProductLineSchema = z.object({
  itemType: z.literal("product"),
  productId: z.string().uuid("Invalid product."),
  variantId: z.string().uuid("Invalid product variant."),
  quantity: z.coerce.number().positive("Quantity must be greater than 0."),
});

export const saleServiceLineSchema = z.object({
  itemType: z.literal("service"),
  name: z.string().trim().min(1, "Service name is required.").max(120),
  unit: z.string().trim().max(24).default("service"),
  quantity: z.coerce.number().positive("Quantity must be greater than 0."),
  unitPrice: z.coerce.number().min(0, "Service price cannot be negative."),
});

export const createSaleSchema = z
  .object({
    idempotencyKey: z
      .string()
      .trim()
      .min(8, "Idempotency key is required.")
      .max(120),
    branchId: z.string().uuid().nullable().optional(),
    customerName: z.string().trim().max(100).optional().default(""),
    customerPhone: optionalCustomerPhone,
    customerEmail: z
      .string()
      .trim()
      .optional()
      .default("")
      .refine((val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), {
        message: "Enter a valid customer email address.",
      }),
    paymentMethod: z.enum(["cash", "upi", "card", "bank_transfer", "other", "due"]),
    paidAmountNow: z.coerce.number().min(0).optional(),
    referenceNo: z.string().trim().max(80).optional().default(""),
    billDiscount: z.coerce.number().min(0).default(0),
    couponCode: z.string().trim().max(24).optional().default(""),
    redeemRewardId: z.string().uuid().optional().nullable(),
    taxRatePercent: z.coerce.number().min(0).max(50).default(0),
    sendReceiptNotification: z.boolean().optional().default(true),
    customReceiptMessage: z.string().trim().max(400).optional().default(""),
    notes: z.string().trim().max(250).optional().default(""),
    items: z
      .array(z.discriminatedUnion("itemType", [saleProductLineSchema, saleServiceLineSchema]))
      .min(1, "Add at least 1 item to generate a bill.")
      .max(100),
  })
  .refine(
    (d) =>
      d.paymentMethod !== "due" ||
      Boolean(d.customerPhone || d.customerName.trim()),
    {
      message:
        "Enter customer name or 10-digit mobile number for Pay Later / Due bills.",
    }
  );

export const refundSaleSchema = z.object({
  paymentMethod: z.enum(["cash", "upi", "card", "bank_transfer", "other"]),
  reason: z.string().trim().min(2, "Provide a refund reason.").max(250),
  restock: z.boolean().default(true),
});
