import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computePlatformAnalytics } from "../src/lib/admin/analytics.ts";
import {
  adminCustomerActionSchema,
  createSupportTicketSchema,
  updatePilotSettingsSchema,
  updateSupportTicketSchema,
} from "../src/lib/validators/phase10.ts";

describe("Phase 10: Super Admin platform analytics", () => {
  it("computes adoption metrics and keeps business GMV distinct from platform subscription MRR", () => {
    const now = new Date("2026-12-15T10:00:00Z");
    const analytics = computePlatformAnalytics({
      businesses: [
        {
          id: "b1",
          category_name: "Grocery",
          approval_status: "approved",
          is_active: true,
          pilot_mode: true,
        },
        {
          id: "b2",
          category_name: "Salon",
          approval_status: "pending",
          is_active: true,
          pilot_mode: true,
        },
        {
          id: "b3",
          category_name: "Grocery",
          approval_status: "suspended",
          is_active: false,
          pilot_mode: false,
        },
      ],
      sales: [
        { business_id: "b1", total_amount: 1200, status: "completed" },
        { business_id: "b1", total_amount: 800, status: "completed" },
        { business_id: "b1", total_amount: 500, status: "refunded" },
      ],
      registeredCustomerCount: 25,
      customerLinks: [
        { phone_e164: "+919876543210", last_visit_at: "2026-12-10T10:00:00Z" },
        { phone_e164: "+919876543210", last_visit_at: "2026-12-12T10:00:00Z" },
        { phone_e164: "+919111111111", last_visit_at: "2026-09-01T10:00:00Z" },
      ],
      activeLoyaltyPrograms: 2,
      totalLoyaltyCards: 14,
      campaignsSent: 3,
      subscriptionMrr: 0,
      now,
    });

    assert.equal(analytics.totalBusinesses, 3);
    assert.equal(analytics.approvedBusinesses, 1);
    assert.equal(analytics.pendingBusinesses, 1);
    assert.equal(analytics.suspendedBusinesses, 1);
    assert.equal(analytics.totalTransactions, 2);
    assert.equal(analytics.businessGmvProcessed, 2000);
    assert.equal(analytics.platformSubscriptionMrr, 0);
    assert.equal(analytics.activeCustomers30d, 1);
    assert.equal(analytics.categoryBreakdown[0].categoryName, "Grocery");
    assert.equal(analytics.categoryBreakdown[0].gmvProcessed, 2000);
  });
});

describe("Phase 10: Super Admin Zod validators", () => {
  it("validates customer moderation, support tickets & pilot config", () => {
    const custOk = adminCustomerActionSchema.safeParse({
      customerId: "11111111-1111-4111-8111-111111111111",
      action: "suspend",
      reason: "Repeated suspicious QR scan attempts",
    });
    assert.equal(custOk.success, true);

    const ticketOk = createSupportTicketSchema.safeParse({
      subject: "Barcode scanner help",
      description: "Need help importing 200 grocery SKUs via CSV.",
      priority: "high",
    });
    assert.equal(ticketOk.success, true);

    const updOk = updateSupportTicketSchema.safeParse({
      ticketId: "11111111-1111-4111-8111-111111111111",
      status: "resolved",
      adminNotes: "Shared sample CSV template.",
    });
    assert.equal(updOk.success, true);

    const cfgOk = updatePilotSettingsSchema.safeParse({
      pilotEnabled: true,
      autoApproveBusinesses: false,
      defaultDailyMessageLimit: 500,
      requireAdminApproval: true,
    });
    assert.equal(cfgOk.success, true);
  });
});
