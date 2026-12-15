import { z } from "zod";
import { normalizeIndianPhone } from "../auth/phone.ts";
import { normalizeVehicleRegistration } from "../services/metrics.ts";

const requiredPhone = z
  .string()
  .trim()
  .transform((val) => normalizeIndianPhone(val))
  .refine((val): val is string => val !== null, {
    message: "Enter a valid 10-digit Indian mobile number.",
  });

const requiredVehicleReg = z
  .string()
  .trim()
  .transform((val) => normalizeVehicleRegistration(val))
  .refine((val): val is string => val !== null, {
    message: "Enter a valid vehicle registration number (e.g. TS09AB1234).",
  });

export const createServiceItemSchema = z.object({
  name: z.string().trim().min(2, "Service name is required.").max(120),
  category: z.string().trim().min(1).max(60).default("General"),
  vehicleType: z.string().trim().max(40).optional().default(""),
  durationMinutes: z.coerce.number().int().min(5).max(480).default(30),
  price: z.coerce.number().min(0, "Price cannot be negative."),
  consumableCost: z.coerce.number().min(0).default(0),
});

export const createVehicleSchema = z.object({
  customerName: z.string().trim().min(2, "Customer name is required.").max(100),
  customerPhone: requiredPhone,
  registrationNumber: requiredVehicleReg,
  vehicleModel: z.string().trim().min(2, "Vehicle model is required.").max(80),
  vehicleType: z
    .enum(["Hatchback", "Sedan", "SUV", "Two-Wheeler", "Commercial"])
    .default("Hatchback"),
  notes: z.string().trim().max(250).optional().default(""),
});

export const createAppointmentSchema = z.object({
  customerName: z.string().trim().min(2, "Customer name is required.").max(100),
  customerPhone: requiredPhone,
  serviceId: z.string().uuid().nullable().optional(),
  serviceName: z.string().trim().min(2, "Service name is required.").max(120),
  staffEmployeeId: z.string().uuid().nullable().optional(),
  staffName: z.string().trim().max(100).optional().default(""),
  scheduledAt: z.string().trim().min(10, "Select appointment date and time."),
  notes: z.string().trim().max(250).optional().default(""),
});

export const updateAppointmentStatusSchema = z.object({
  appointmentId: z.string().uuid("Valid appointment ID required."),
  status: z.enum([
    "scheduled",
    "in_progress",
    "completed",
    "cancelled",
    "no_show",
  ]),
});

export const recordServiceCompletionSchema = z.object({
  appointmentId: z.string().uuid().nullable().optional(),
  serviceId: z.string().uuid().nullable().optional(),
  serviceName: z.string().trim().min(2, "Service name is required.").max(120),
  customerName: z.string().trim().min(2, "Customer name is required.").max(100),
  customerPhone: requiredPhone,
  vehicleId: z.string().uuid().nullable().optional(),
  vehicleRegistration: z.string().trim().max(20).optional().default(""),
  staffEmployeeId: z.string().uuid().nullable().optional(),
  staffName: z.string().trim().max(100).optional().default(""),
  servicePrice: z.coerce.number().min(0),
  consumableCost: z.coerce.number().min(0).default(0),
  paymentMethod: z.enum(["cash", "upi", "card", "bank_transfer", "other"]),
  feedbackRating: z.coerce.number().int().min(1).max(5).nullable().optional(),
  feedbackNotes: z.string().trim().max(250).optional().default(""),
});

export const createConsumableSchema = z.object({
  itemName: z.string().trim().min(2, "Consumable name is required.").max(120),
  unit: z.string().trim().min(1).max(24).default("unit"),
  quantity: z.coerce.number().positive("Quantity must be > 0."),
  purchaseCost: z.coerce.number().min(0),
  notes: z.string().trim().max(250).optional().default(""),
});
