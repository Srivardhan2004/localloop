import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeServiceAnalytics,
  normalizeVehicleRegistration,
} from "../src/lib/services/metrics.ts";
import {
  createAppointmentSchema,
  createServiceItemSchema,
  createVehicleSchema,
  recordServiceCompletionSchema,
} from "../src/lib/validators/phase8.ts";

describe("Phase 8: Vehicle normalization & service analytics", () => {
  it("normalizes Indian vehicle registration plates cleanly", () => {
    assert.equal(normalizeVehicleRegistration("ts 09 ab-1234"), "TS09AB1234");
    assert.equal(normalizeVehicleRegistration("KA01MH9999"), "KA01MH9999");
    assert.equal(normalizeVehicleRegistration("12"), null);
  });

  it("computes service revenue, staff leaderboard, appointments today & average rating", () => {
    const analytics = computeServiceAnalytics({
      todayIso: "2026-12-16",
      records: [
        {
          staff_name: "Priya",
          service_price: 500,
          consumable_cost: 40,
          feedback_rating: 5,
          performed_at: "2026-12-16T09:00:00Z",
        },
        {
          staff_name: "Ravi",
          service_price: 300,
          consumable_cost: 20,
          feedback_rating: 4,
          performed_at: "2026-12-16T10:00:00Z",
        },
        {
          staff_name: "Priya",
          service_price: 700,
          consumable_cost: 60,
          feedback_rating: 5,
          performed_at: "2026-12-15T14:00:00Z",
        },
      ],
      appointments: [
        { scheduled_at: "2026-12-16T12:00:00Z", status: "scheduled" },
        { scheduled_at: "2026-12-16T15:00:00Z", status: "cancelled" },
        { scheduled_at: "2026-12-17T11:00:00Z", status: "scheduled" },
      ],
      consumables: [{ purchase_cost: 1200 }, { purchase_cost: 450 }],
    });

    assert.equal(analytics.totalServicesCompleted, 3);
    assert.equal(analytics.totalServiceRevenue, 1500);
    assert.equal(analytics.totalConsumableCostUsed, 120);
    assert.equal(analytics.totalConsumablesPurchased, 1650);
    assert.equal(analytics.appointmentsToday, 1);
    assert.equal(analytics.pendingAppointments, 2);
    assert.equal(analytics.averageRating, 4.67);
    assert.deepEqual(analytics.staffLeaderboard, [
      { staffName: "Priya", servicesCount: 2, revenue: 1200 },
      { staffName: "Ravi", servicesCount: 1, revenue: 300 },
    ]);
  });
});

describe("Phase 8: Salon & Car Wash Zod validation", () => {
  it("validates services, vehicles, appointments, and completion records", () => {
    assert.equal(
      createServiceItemSchema.safeParse({
        name: "Foam Wash",
        category: "Wash",
        vehicleType: "SUV",
        durationMinutes: 45,
        price: 450,
        consumableCost: 40,
      }).success,
      true
    );

    const veh = createVehicleSchema.safeParse({
      customerName: "Kiran",
      customerPhone: "9876543210",
      registrationNumber: "ts 09 xy 4321",
      vehicleModel: "Hyundai Creta",
      vehicleType: "SUV",
    });
    assert.equal(veh.success, true);
    if (veh.success) {
      assert.equal(veh.data.registrationNumber, "TS09XY4321");
      assert.equal(veh.data.customerPhone, "+919876543210");
    }

    assert.equal(
      createAppointmentSchema.safeParse({
        customerName: "Meena",
        customerPhone: "9123456789",
        serviceName: "Hair Spa",
        scheduledAt: "2026-12-16T16:30",
      }).success,
      true
    );

    assert.equal(
      recordServiceCompletionSchema.safeParse({
        serviceName: "Haircut",
        customerName: "Meena",
        customerPhone: "9123456789",
        servicePrice: 250,
        paymentMethod: "upi",
        feedbackRating: 5,
      }).success,
      true
    );
  });
});
