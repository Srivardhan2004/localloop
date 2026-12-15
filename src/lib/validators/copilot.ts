import { z } from "zod";

export const copilotRequestSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, "Please enter a question or command.")
    .max(600, "Message must be 600 characters or fewer."),
  structuredProduct: z
    .object({
      name: z.string().trim().min(1),
      purchaseCost: z.coerce.number().min(0),
      mrp: z.coerce.number().min(0),
      sellingPrice: z.coerce.number().min(0),
      qty: z.coerce.number().min(0),
      unit: z.string().trim().min(1).default("pcs"),
      expiryDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional()
        .nullable(),
    })
    .optional(),
});
