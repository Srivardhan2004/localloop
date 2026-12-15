import { z } from "zod";
import { normalizeIndianPhone } from "../auth/phone.ts";

const optionalPhone = z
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

const optionalIsoDate = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine((val) => val === null || /^\d{4}-\d{2}-\d{2}$/.test(val), {
    message: "Date must be in YYYY-MM-DD format.",
  });

export const createSupplierSchema = z.object({
  name: z.string().trim().min(2, "Supplier name is required.").max(120),
  contactPerson: z.string().trim().max(100).optional().default(""),
  phone: optionalPhone,
  email: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
      message: "Enter a valid email address.",
    }),
  gstin: z.string().trim().max(20).optional().default(""),
  address: z.string().trim().max(250).optional().default(""),
  notes: z.string().trim().max(300).optional().default(""),
});

export const purchaseLineItemSchema = z.object({
  productId: z.string().uuid("Select a valid product."),
  variantId: z.string().uuid("Select a valid variant."),
  batchNumber: z.string().trim().min(1, "Batch number is required.").max(64),
  expiryDate: optionalIsoDate,
  quantity: z.coerce.number().positive("Quantity must be greater than 0."),
  unitCost: z.coerce.number().min(0, "Unit cost cannot be negative."),
  mrp: z.coerce.number().min(0, "MRP cannot be negative."),
  sellingPrice: z.coerce.number().min(0, "Selling price cannot be negative."),
});

export const createPurchaseSchema = z.object({
  supplierId: z.string().uuid("Select a supplier."),
  branchId: z.string().uuid().nullable().optional(),
  invoiceNumber: z.string().trim().min(1, "Invoice number is required.").max(64),
  invoiceDate: optionalIsoDate,
  taxAmount: z.coerce.number().min(0).default(0),
  paidAmount: z.coerce.number().min(0).default(0),
  notes: z.string().trim().max(300).optional().default(""),
  items: z
    .array(purchaseLineItemSchema)
    .min(1, "Add at least 1 product line item.")
    .max(100),
});

export const recordSupplierPaymentSchema = z.object({
  supplierId: z.string().uuid("Valid supplier ID is required."),
  purchaseId: z.string().uuid().nullable().optional(),
  amount: z.coerce.number().positive("Payment amount must be greater than 0."),
  paymentMethod: z.enum(["cash", "upi", "card", "bank_transfer", "other"]),
  referenceNo: z.string().trim().max(80).optional().default(""),
  paidAt: optionalIsoDate,
  notes: z.string().trim().max(250).optional().default(""),
});

export const createExpenseSchema = z.object({
  title: z.string().trim().min(2, "Expense title is required.").max(140),
  categoryName: z.string().trim().min(1, "Category is required.").max(80),
  branchId: z.string().uuid().nullable().optional(),
  amount: z.coerce.number().positive("Expense amount must be greater than 0."),
  expenseDate: optionalIsoDate,
  paymentMethod: z.enum(["cash", "upi", "card", "bank_transfer", "other"]),
  referenceNo: z.string().trim().max(80).optional().default(""),
  notes: z.string().trim().max(300).optional().default(""),
});
