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

export const createProductSchema = z.object({
  name: z.string().trim().min(1, "Product name is required.").max(140),
  sku: z.string().trim().max(64).optional().default(""),
  barcode: z.string().trim().max(64).optional().default(""),
  categoryName: z.string().trim().max(80).optional().default(""),
  brand: z.string().trim().max(80).optional().default(""),
  unit: z.string().trim().min(1).max(24).default("pcs"),
  description: z.string().trim().max(500).optional().default(""),
  hasVariants: z.boolean().optional().default(false),
  trackExpiry: z.boolean().optional().default(false),
  lowStockThreshold: z.coerce.number().min(0).max(100000).default(5),
  variantName: z.string().trim().max(80).optional().default("Standard"),
  size: z.string().trim().max(30).optional().default(""),
  colour: z.string().trim().max(30).optional().default(""),
  purchaseCost: z.coerce.number().min(0, "Purchase cost cannot be negative."),
  mrp: z.coerce.number().min(0, "MRP cannot be negative."),
  sellingPrice: z.coerce.number().min(0, "Selling price cannot be negative."),
  quantity: z.coerce.number().min(0, "Initial stock cannot be negative."),
  batchNumber: z.string().trim().min(1).max(64).default("BATCH-01"),
  supplierName: z.string().trim().max(120).optional().default(""),
  manufacturedDate: optionalIsoDate,
  expiryDate: optionalIsoDate,
  branchId: z.string().uuid().nullable().optional(),
});

export const addBatchSchema = z.object({
  productId: z.string().uuid("Valid product ID is required."),
  variantId: z.string().uuid("Valid variant ID is required."),
  branchId: z.string().uuid().nullable().optional(),
  batchNumber: z.string().trim().min(1, "Batch number is required.").max(64),
  supplierName: z.string().trim().max(120).optional().default(""),
  manufacturedDate: optionalIsoDate,
  expiryDate: optionalIsoDate,
  purchaseCost: z.coerce.number().min(0),
  mrp: z.coerce.number().min(0),
  sellingPrice: z.coerce.number().min(0),
  quantity: z.coerce.number().positive("Quantity must be greater than 0."),
});

export const addVariantSchema = z.object({
  productId: z.string().uuid("Valid product ID is required."),
  size: z.string().trim().max(30).optional().default(""),
  colour: z.string().trim().max(30).optional().default(""),
  variantName: z.string().trim().min(1, "Variant name is required.").max(80),
  sku: z.string().trim().max(64).optional().default(""),
  barcode: z.string().trim().max(64).optional().default(""),
  purchaseCost: z.coerce.number().min(0),
  mrp: z.coerce.number().min(0),
  sellingPrice: z.coerce.number().min(0),
  quantity: z.coerce.number().min(0).default(0),
  batchNumber: z.string().trim().min(1).max(64).default("VAR-01"),
  branchId: z.string().uuid().nullable().optional(),
});

export const stockAdjustmentSchema = z.object({
  batchId: z.string().uuid("Valid batch ID is required."),
  movementType: z.enum([
    "manual_add",
    "adjustment_add",
    "adjustment_remove",
    "damaged",
    "returned",
    "expired_writeoff",
  ]),
  quantity: z.coerce.number().positive("Quantity must be greater than 0."),
  reason: z.string().trim().max(250).optional().default(""),
});

export const clearanceActionSchema = z.object({
  batchId: z.string().uuid("Valid batch ID is required."),
  action: z.enum(["approve_clearance", "clear_clearance", "block_expired"]),
  clearancePrice: z.coerce.number().positive().optional(),
});

export const importItemSchema = z.object({
  name: z.string().trim().min(1).max(140),
  sku: z.string().trim().max(64).optional().default(""),
  barcode: z.string().trim().max(64).optional().default(""),
  category: z.string().trim().max(80).optional().default(""),
  brand: z.string().trim().max(80).optional().default(""),
  unit: z.string().trim().min(1).max(24).default("pcs"),
  size: z.string().trim().max(30).optional().default(""),
  colour: z.string().trim().max(30).optional().default(""),
  batchNumber: z.string().trim().min(1).max(64).default("BATCH-01"),
  supplierName: z.string().trim().max(120).optional().default(""),
  purchaseCost: z.coerce.number().min(0),
  mrp: z.coerce.number().min(0),
  sellingPrice: z.coerce.number().min(0),
  quantity: z.coerce.number().min(0),
  expiryDate: optionalIsoDate,
});

export const bulkImportSchema = z.object({
  branchId: z.string().uuid().nullable().optional(),
  items: z
    .array(importItemSchema)
    .min(1, "At least 1 valid product row is required.")
    .max(500, "Import at most 500 rows per upload."),
});
