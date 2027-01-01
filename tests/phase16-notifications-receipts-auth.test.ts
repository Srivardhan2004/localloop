import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  hasChannelConsent,
  planCampaignDispatch,
  type CampaignAudienceCandidate,
} from "../src/lib/marketing/engine.ts";
import { buildWelcomingReceiptEmailHtml } from "../src/lib/messaging/email.ts";
import { updateBusinessProfileSchema } from "../src/lib/validators/phase2.ts";
import { createSaleSchema } from "../src/lib/validators/phase5.ts";
import { createCampaignSchema } from "../src/lib/validators/phase9.ts";

describe("Phase 16: Multi-Channel Messaging, Custom Receipt Notes & Printable Bills", () => {
  it("supports 'all' multi-channel campaign dispatch with consent enforcement", () => {
    const parsed = createCampaignSchema.safeParse({
      title: "Weekend Special Offer",
      campaignType: "discount_coupon",
      channel: "all",
      targetSegment: "all_opted_in",
      messageBody: "Hi {{customer_name}}, enjoy 15% OFF at {{business_name}}!",
    });
    assert.equal(parsed.success, true);

    const candidates: CampaignAudienceCandidate[] = [
      {
        id: "c-opted",
        customer_user_id: "u-1",
        full_name: "Priya",
        phone_e164: "+919876543210",
        email: "priya@example.com",
        birthday: null,
        total_visits: 3,
        total_spent: 1500,
        first_visit_at: "2026-10-01T00:00:00Z",
        last_visit_at: "2026-12-01T00:00:00Z",
        marketing_consent: true,
        whatsapp_consent: true,
        sms_consent: false,
        email_consent: true,
      },
      {
        id: "c-opted-out",
        customer_user_id: "u-2",
        full_name: "Ravi",
        phone_e164: "+919876543211",
        email: null,
        birthday: null,
        total_visits: 1,
        total_spent: 300,
        first_visit_at: "2026-12-01T00:00:00Z",
        last_visit_at: "2026-12-01T00:00:00Z",
        marketing_consent: false,
        whatsapp_consent: false,
        sms_consent: false,
        email_consent: false,
      },
    ];

    assert.equal(hasChannelConsent(candidates[0], "all").allowed, true);
    assert.equal(hasChannelConsent(candidates[1], "all").allowed, false);

    const plan = planCampaignDispatch({
      candidates,
      segment: "all_opted_in",
      channel: "all",
      usedMessagesToday: 0,
    });
    assert.equal(plan.eligibleRecipients.length, 1);
    assert.equal(plan.skippedNoConsent.length, 1);
  });

  it("validates optional customerEmail and customReceiptMessage on POS checkout", () => {
    const valid = createSaleSchema.safeParse({
      idempotencyKey: "12345678-1234-1234-1234-123456789012",
      customerName: "Ananya",
      customerPhone: "9876543210",
      customerEmail: "ananya@example.com",
      paymentMethod: "upi",
      customReceiptMessage: "Show this receipt within 7 days for 10% OFF!",
      items: [
        {
          itemType: "service",
          name: "Haircut",
          unit: "service",
          quantity: 1,
          unitPrice: 250,
        },
      ],
    });
    assert.equal(valid.success, true);

    const invalidEmail = createSaleSchema.safeParse({
      idempotencyKey: "12345678-1234-1234-1234-123456789012",
      customerEmail: "not-an-email",
      paymentMethod: "cash",
      items: [
        {
          itemType: "service",
          name: "Wash",
          unit: "service",
          quantity: 1,
          unitPrice: 100,
        },
      ],
    });
    assert.equal(invalidEmail.success, false);
  });

  it("validates customReceiptNote inside business profile settings", () => {
    const res = updateBusinessProfileSchema.safeParse({
      name: "Sri Sai Kirana",
      phone: "9876543210",
      city: "Korutla",
      customReceiptNote: "Thank you for supporting local business!",
    });
    assert.equal(res.success, true);
  });

  it("renders welcoming HTML email receipts safely with custom owner message escaped", () => {
    const html = buildWelcomingReceiptEmailHtml({
      businessName: "Fresh Mart",
      customerName: "Kiran",
      billNumber: "INV-2027-001",
      totalAmount: 450,
      discountAmount: 50,
      paymentMethod: "upi",
      itemsSummary: "Rice x1, Milk x2",
      receiptUrl: "https://localloop-two-red.vercel.app/receipt/123",
      customMessage: "Visit Sunday for 20% off <script>alert(1)</script>",
      loyaltyText: "4/5 stamps earned",
    });

    assert.equal(html.includes("Thank you for visiting Fresh Mart!"), true);
    assert.equal(html.includes("Your Savings:"), true);
    assert.equal(html.includes("INV-2027-001"), true);
    assert.equal(html.includes("<script>"), false);
    assert.equal(html.includes("&lt;script&gt;"), true);
  });
});
