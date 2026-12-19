import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  hasChannelConsent,
  matchesTargetSegment,
  planCampaignDispatch,
  renderCampaignMessage,
  type CampaignAudienceCandidate,
} from "../src/lib/marketing/engine.ts";
import {
  getMsg91Status,
  toMsg91Mobile,
} from "../src/lib/messaging/msg91-helpers.ts";
import {
  createCampaignSchema,
  customerNotificationActionSchema,
} from "../src/lib/validators/phase9.ts";

const NOW = new Date("2026-12-15T10:00:00Z");

const SAMPLE_CANDIDATES: CampaignAudienceCandidate[] = [
  {
    id: "c1",
    customer_user_id: "u1",
    full_name: "Aarav Sharma",
    phone_e164: "+919876543210",
    email: "aarav@example.com",
    birthday: "1995-12-20",
    total_visits: 6,
    total_spent: 6200,
    first_visit_at: "2026-06-01T10:00:00Z",
    last_visit_at: "2026-12-10T10:00:00Z",
    marketing_consent: true,
    whatsapp_consent: true,
    sms_consent: false,
    email_consent: true,
  },
  {
    id: "c2",
    customer_user_id: null,
    full_name: "Meera Nair",
    phone_e164: "+919123456789",
    email: null,
    birthday: "1992-05-10",
    total_visits: 2,
    total_spent: 1500,
    first_visit_at: "2026-09-01T10:00:00Z",
    last_visit_at: "2026-10-01T10:00:00Z",
    marketing_consent: true,
    whatsapp_consent: false,
    sms_consent: true,
    email_consent: false,
  },
  {
    id: "c3",
    customer_user_id: null,
    full_name: "Rohan Verma",
    phone_e164: "+919998887776",
    email: "rohan@example.com",
    birthday: "1990-12-01",
    total_visits: 3,
    total_spent: 2500,
    first_visit_at: "2026-08-01T10:00:00Z",
    last_visit_at: "2026-10-05T10:00:00Z",
    marketing_consent: false,
    whatsapp_consent: false,
    sms_consent: false,
    email_consent: false,
  },
];

describe("Phase 9: Marketing targeting, consent & quota guard", () => {
  it("matches CRM segments and birthday month accurately", () => {
    assert.equal(matchesTargetSegment(SAMPLE_CANDIDATES[0], "high_value", NOW), true);
    assert.equal(matchesTargetSegment(SAMPLE_CANDIDATES[0], "birthday_month", NOW), true);
    assert.equal(matchesTargetSegment(SAMPLE_CANDIDATES[1], "inactive", NOW), true);
    assert.equal(matchesTargetSegment(SAMPLE_CANDIDATES[1], "birthday_month", NOW), false);
  });

  it("enforces marketing and channel-specific consent strictly", () => {
    assert.equal(hasChannelConsent(SAMPLE_CANDIDATES[0], "whatsapp").allowed, true);
    assert.equal(hasChannelConsent(SAMPLE_CANDIDATES[0], "sms").allowed, false);
    assert.equal(hasChannelConsent(SAMPLE_CANDIDATES[1], "email").allowed, false);
    assert.equal(hasChannelConsent(SAMPLE_CANDIDATES[2], "in_app").allowed, false);
  });

  it("plans dispatch excluding non-consented customers and enforcing daily quota", () => {
    const plan = planCampaignDispatch({
      candidates: SAMPLE_CANDIDATES,
      segment: "inactive",
      channel: "in_app",
      usedMessagesToday: 10,
      now: NOW,
    });

    assert.equal(plan.segmentMatchesCount, 2);
    assert.equal(plan.eligibleRecipients.length, 1);
    assert.equal(plan.eligibleRecipients[0].id, "c2");
    assert.equal(plan.skippedNoConsent.length, 1);
    assert.equal(plan.quotaExceeded, false);

    const quotaPlan = planCampaignDispatch({
      candidates: SAMPLE_CANDIDATES,
      segment: "all_opted_in",
      channel: "in_app",
      usedMessagesToday: 500,
      now: NOW,
    });
    assert.equal(quotaPlan.quotaExceeded, true);
    assert.equal(quotaPlan.remainingQuota, 0);
  });

  it("renders personalized message templates with coupon suffix", () => {
    const msg = renderCampaignMessage(
      "Hi {{customer_name}}, visit {{business_name}}!{{coupon_suffix}}",
      {
        customerName: "Aarav",
        businessName: "FreshMart",
        couponCode: "save10",
      }
    );
    assert.equal(
      msg,
      "Hi Aarav, visit FreshMart! Use code SAVE10 at checkout."
    );
  });
});

describe("Phase 9: Marketing & notification Zod schemas", () => {
  it("validates campaign creation and customer notification actions", () => {
    const valid = createCampaignSchema.safeParse({
      title: "Weekend Clearance",
      campaignType: "clearance_offer",
      channel: "whatsapp",
      targetSegment: "all_opted_in",
      messageBody: "Get 20% off clearance dairy products today!",
    });
    assert.equal(valid.success, true);

    const invalid = createCampaignSchema.safeParse({
      title: "A",
      campaignType: "clearance_offer",
      messageBody: "Hi",
    });
    assert.equal(invalid.success, false);

    const actionOk = customerNotificationActionSchema.safeParse({
      notificationId: "11111111-1111-4111-8111-111111111111",
      action: "unsubscribe_business",
    });
    assert.equal(actionOk.success, true);

    assert.equal(toMsg91Mobile("+919876543210"), "919876543210");
    assert.equal(toMsg91Mobile("8919655002"), "918919655002");
    assert.equal(toMsg91Mobile("08919655002"), "918919655002");
    const status = getMsg91Status();
    assert.equal(typeof status.smsOtpConfigured, "boolean");
  });
});
