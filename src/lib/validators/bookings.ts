import { z } from "zod";

export const createCustomerServiceBookingSchema = z.object({
  bookingType: z.literal("service"),
  businessId: z.string().uuid(),
  serviceId: z.string().uuid().optional().nullable(),
  serviceName: z.string().trim().min(2).max(140),
  scheduledAt: z.string().min(4),
  vehicleRegistration: z.string().trim().max(30).optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
});

export const createCustomerOrderBookingSchema = z.object({
  bookingType: z.literal("order"),
  businessId: z.string().uuid(),
  fulfillmentType: z.enum(["pickup", "delivery"]).default("pickup"),
  preferredAt: z.string().min(4),
  deliveryAddress: z.string().trim().max(260).optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.string().uuid().optional().nullable(),
        productName: z.string().trim().min(1).max(140),
        variantName: z.string().trim().max(80).optional().nullable(),
        unit: z.string().trim().max(30).optional().nullable(),
        qty: z.coerce.number().positive().max(1000),
        unitPrice: z.coerce.number().min(0).max(1_000_000).default(0),
      })
    )
    .min(1, "Add at least one item to book an order.")
    .max(30),
});

export const customerCancelBookingSchema = z.object({
  bookingType: z.enum(["service", "order"]),
  bookingId: z.string().min(4),
});

export const vendorOrderBookingUpdateSchema = z.object({
  bookingId: z.string().min(4),
  status: z.enum(["pending", "confirmed", "ready", "completed", "cancelled"]),
  vendorNote: z.string().trim().max(300).optional().nullable(),
});
