import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  classifyCustomerSegments,
  computeCrmSummary,
} from "../src/lib/crm/segmentation.ts";
import {
  customerPortalLinkUpdateSchema,
  upsertCrmCustomerSchema,
} from "../src/lib/validators/phase6.ts";

describe("Phase 6: Customer segmentation & CRM summary", () => {
  const now = new Date("2026-12-16T00:00:00Z");

  it("classifies new, returning, frequent, high-value, and inactive customers", () => {
    const newCust = classifyCustomerSegments(
      {
        total_visits: 1,
        total_spent: 250,
        last_visit_at: "2026-12-15T10:00:00Z",
        first_visit_at: "2026-12-15T10:00:00Z",
      },
      now
    );
    assert.equal(newCust.primarySegment, "new");

    const vipFrequent = classifyCustomerSegments(
      {
        total_visits: 7,
        total_spent: 6200,
        last_visit_at: "2026-12-12T10:00:00Z",
        first_visit_at: "2026-10-01T10:00:00Z",
      },
      now
    );
    assert.equal(vipFrequent.primarySegment, "high_value");
    assert.equal(vipFrequent.segments.includes("frequent"), true);
    assert.equal(vipFrequent.segments.includes("returning"), true);

    const inactive = classifyCustomerSegments(
      {
        total_visits: 4,
        total_spent: 2100,
        last_visit_at: "2026-10-20T10:00:00Z",
        first_visit_at: "2026-08-01T10:00:00Z",
      },
      now
    );
    assert.equal(inactive.primarySegment, "inactive");
    assert.equal(inactive.daysSinceLastVisit >= 30, true);
  });

  it("computes CRM summary counts accurately", () => {
    const summary = computeCrmSummary(
      [
        {
          total_visits: 1,
          total_spent: 300,
          last_visit_at: "2026-12-15T10:00:00Z",
          first_visit_at: "2026-12-15T10:00:00Z",
          marketing_consent: false,
        },
        {
          total_visits: 3,
          total_spent: 5500,
          last_visit_at: "2026-12-10T10:00:00Z",
          first_visit_at: "2026-11-01T10:00:00Z",
          marketing_consent: true,
        },
        {
          total_visits: 2,
          total_spent: 800,
          last_visit_at: "2026-10-01T10:00:00Z",
          first_visit_at: "2026-09-01T10:00:00Z",
          marketing_consent: true,
        },
      ],
      now
    );

    assert.equal(summary.totalCustomers, 3);
    assert.equal(summary.returningCustomers, 1);
    assert.equal(summary.highValueCustomers, 1);
    assert.equal(summary.inactiveCustomers, 1);
    assert.equal(summary.optedInCustomers, 2);
  });
});

describe("Phase 6: CRM & consent validation", () => {
  it("normalizes phone and defaults promotional consents to false", () => {
    const parsed = upsertCrmCustomerSchema.safeParse({
      fullName: "Lakshmi Devi",
      phone: "9876543210",
    });

    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.phone, "+919876543210");
      assert.equal(parsed.data.marketingConsent, false);
      assert.equal(parsed.data.whatsappConsent, false);
      assert.equal(parsed.data.smsConsent, false);
      assert.equal(parsed.data.emailConsent, false);
    }

    assert.equal(
      customerPortalLinkUpdateSchema.safeParse({
        linkId: "11111111-1111-4111-8111-111111111111",
        marketingConsent: false,
        isFavourite: true,
      }).success,
      true
    );
  });
});
