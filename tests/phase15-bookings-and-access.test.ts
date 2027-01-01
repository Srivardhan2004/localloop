import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getCategoryBlueprint } from "../src/lib/business/categories.ts";
import {
  createCustomerOrderBookingSchema,
  createCustomerServiceBookingSchema,
  customerCancelBookingSchema,
  vendorOrderBookingUpdateSchema,
} from "../src/lib/validators/bookings.ts";

describe("Phase 15: Category route parity & Customer appointment/order bookings", () => {
  it("exposes Customer Bookings & core routes across all 9 seeded business categories", () => {
    const slugs = [
      "grocery",
      "supermarket",
      "clothing",
      "electronics",
      "restaurant_cafe",
      "salon",
      "car_wash",
      "gym",
      "medical",
    ];

    for (const slug of slugs) {
      const bp = getCategoryBlueprint(slug);
      const hrefs = bp.defaultNav.map((n) => n.href);
      assert.ok(hrefs.includes("/vendor"), `${slug} missing /vendor`);
      assert.ok(hrefs.includes("/vendor/pos"), `${slug} missing /vendor/pos`);
      assert.ok(hrefs.includes("/vendor/services"), `${slug} missing /vendor/services`);
      assert.ok(hrefs.includes("/vendor/loyalty"), `${slug} missing /vendor/loyalty`);
      if (slug === "medical") {
        assert.ok(hrefs.includes("/vendor/medical"), "medical missing /vendor/medical");
        assert.ok(hrefs.includes("/vendor/expiry"), "medical missing /vendor/expiry");
      }
      if (slug === "gym") {
        assert.ok(hrefs.includes("/vendor/gym"), "gym missing /vendor/gym");
      }
    }
  });

  it("validates customer service appointments, order booking requests, and cancellations", () => {
    const svc = createCustomerServiceBookingSchema.safeParse({
      bookingType: "service",
      businessId: "11111111-1111-4111-8111-111111111111",
      serviceName: "Full Car Wash",
      scheduledAt: "2027-01-02T10:30",
      vehicleRegistration: "TS09AB1234",
      notes: "Interior vacuuming needed",
    });
    assert.equal(svc.success, true);

    const order = createCustomerOrderBookingSchema.safeParse({
      bookingType: "order",
      businessId: "11111111-1111-4111-8111-111111111111",
      fulfillmentType: "pickup",
      preferredAt: "2027-01-02T18:00",
      items: [
        {
          productName: "Basmati Rice 5kg",
          qty: 2,
          unitPrice: 450,
          unit: "bag",
        },
      ],
    });
    assert.equal(order.success, true);

    const emptyOrder = createCustomerOrderBookingSchema.safeParse({
      bookingType: "order",
      businessId: "11111111-1111-4111-8111-111111111111",
      fulfillmentType: "pickup",
      preferredAt: "2027-01-02T18:00",
      items: [],
    });
    assert.equal(emptyOrder.success, false);

    assert.equal(
      customerCancelBookingSchema.safeParse({
        bookingType: "order",
        bookingId: "booking-1234",
      }).success,
      true
    );

    assert.equal(
      vendorOrderBookingUpdateSchema.safeParse({
        bookingId: "booking-1234",
        status: "ready",
        vendorNote: "Packed at counter 1",
      }).success,
      true
    );
  });
});
