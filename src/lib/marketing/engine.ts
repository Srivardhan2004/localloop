import {
  classifyCustomerSegments,
  type CustomerSegment,
} from "../crm/segmentation.ts";

export const DAILY_CAMPAIGN_MESSAGE_LIMIT = 500;

export type CampaignChannel = "in_app" | "whatsapp" | "sms" | "email" | "all";
export type CampaignTargetSegment =
  | "all_opted_in"
  | CustomerSegment
  | "birthday_month";

export interface MarketingTemplate {
  key: string;
  label: string;
  campaignType:
    | "discount_coupon"
    | "festival_offer"
    | "birthday_offer"
    | "clearance_offer"
    | "appointment_reminder"
    | "renewal_reminder"
    | "loyalty_reward"
    | "reengagement";
  defaultTitle: string;
  body: string;
}

export const CAMPAIGN_TEMPLATES: MarketingTemplate[] = [
  {
    key: "grocery_clearance",
    label: "Grocery Weekend Clearance",
    campaignType: "clearance_offer",
    defaultTitle: "Weekend Clearance Savings",
    body: "Hi {{customer_name}}, selected fresh & packaged items at {{business_name}} are on special clearance prices this weekend.{{coupon_suffix}}",
  },
  {
    key: "carwash_almost_reward",
    label: "Car Wash Milestone Reminder",
    campaignType: "loyalty_reward",
    defaultTitle: "1 Visit Away From Your Free Wash",
    body: "Hi {{customer_name}}, you are close to unlocking your next reward at {{business_name}}. Visit us soon and show your LocalLoop QR card!",
  },
  {
    key: "salon_miss_you",
    label: "Salon Re-Engagement (30d+)",
    campaignType: "reengagement",
    defaultTitle: "We Miss You! Special Return Offer",
    body: "Hi {{customer_name}}, it has been a while since your last visit to {{business_name}}. Book this week and enjoy a special returning-guest offer.{{coupon_suffix}}",
  },
  {
    key: "birthday_treat",
    label: "Birthday Special Offer",
    campaignType: "birthday_offer",
    defaultTitle: "Happy Birthday Gift From Us!",
    body: "Happy Birthday {{customer_name}}! Celebrate with a special treat at {{business_name}} this month.{{coupon_suffix}}",
  },
  {
    key: "festival_promo",
    label: "Festival Offer",
    campaignType: "festival_offer",
    defaultTitle: "Festive Celebration Offer",
    body: "Hi {{customer_name}}, celebrate the festive season with special savings at {{business_name}}.{{coupon_suffix}}",
  },
  {
    key: "renewal_alert",
    label: "Membership / Service Renewal",
    campaignType: "renewal_reminder",
    defaultTitle: "Time to Renew Your Plan",
    body: "Hi {{customer_name}}, your plan or regular service window at {{business_name}} is due for renewal. Renew early to keep your benefits active!",
  },
];

export interface CampaignAudienceCandidate {
  id: string;
  customer_user_id: string | null;
  full_name: string;
  phone_e164: string;
  email: string | null;
  birthday: string | null;
  total_visits: number;
  total_spent: number;
  first_visit_at: string;
  last_visit_at: string | null;
  marketing_consent: boolean;
  whatsapp_consent: boolean;
  sms_consent: boolean;
  email_consent: boolean;
}

export function matchesTargetSegment(
  candidate: CampaignAudienceCandidate,
  segment: CampaignTargetSegment,
  now = new Date()
): boolean {
  if (segment === "all_opted_in") return true;

  if (segment === "birthday_month") {
    if (!candidate.birthday) return false;
    const parts = candidate.birthday.split("-");
    if (parts.length < 2) return false;
    const birthMonth = Number(parts[1]);
    return birthMonth === now.getUTCMonth() + 1;
  }

  const cls = classifyCustomerSegments(
    {
      total_visits: candidate.total_visits,
      total_spent: candidate.total_spent,
      last_visit_at: candidate.last_visit_at,
      first_visit_at: candidate.first_visit_at,
      marketing_consent: candidate.marketing_consent,
    },
    now
  );
  return cls.segments.includes(segment);
}

export function hasChannelConsent(
  candidate: CampaignAudienceCandidate,
  channel: CampaignChannel
): { allowed: boolean; reason?: string } {
  if (!candidate.marketing_consent) {
    return { allowed: false, reason: "Customer has not opted in to marketing." };
  }
  if (channel === "whatsapp" && !candidate.whatsapp_consent) {
    return { allowed: false, reason: "Customer opted out of WhatsApp messages." };
  }
  if (channel === "sms" && !candidate.sms_consent) {
    return { allowed: false, reason: "Customer opted out of SMS messages." };
  }
  if (channel === "email") {
    if (!candidate.email_consent) {
      return { allowed: false, reason: "Customer opted out of email offers." };
    }
    if (!candidate.email || !candidate.email.includes("@")) {
      return { allowed: false, reason: "Customer email address missing." };
    }
  }
  // When channel === "all", every marketing_consent customer receives their App Screen Popup
  // plus whichever SMS, WhatsApp, and Email channels they opted into.
  return { allowed: true };
}

export function renderCampaignMessage(
  body: string,
  vars: {
    customerName: string;
    businessName: string;
    couponCode?: string | null;
  }
): string {
  const couponSuffix = vars.couponCode
    ? ` Use code ${vars.couponCode.toUpperCase()} at checkout.`
    : "";

  return body
    .replaceAll("{{customer_name}}", vars.customerName.trim() || "Valued Customer")
    .replaceAll("{{business_name}}", vars.businessName.trim() || "our store")
    .replaceAll("{{coupon_code}}", vars.couponCode?.toUpperCase() ?? "")
    .replaceAll("{{coupon_suffix}}", couponSuffix)
    .trim();
}

export function mapCampaignNotificationType(
  campaignType: MarketingTemplate["campaignType"]
):
  | "offer"
  | "loyalty_reward"
  | "appointment_reminder"
  | "renewal_reminder"
  | "clearance" {
  switch (campaignType) {
    case "loyalty_reward":
      return "loyalty_reward";
    case "appointment_reminder":
      return "appointment_reminder";
    case "renewal_reminder":
      return "renewal_reminder";
    case "clearance_offer":
      return "clearance";
    default:
      return "offer";
  }
}

export function planCampaignDispatch(params: {
  candidates: readonly CampaignAudienceCandidate[];
  segment: CampaignTargetSegment;
  channel: CampaignChannel;
  usedMessagesToday: number;
  dailyLimit?: number;
  now?: Date;
}) {
  const limit = params.dailyLimit ?? DAILY_CAMPAIGN_MESSAGE_LIMIT;
  const now = params.now ?? new Date();
  const remainingQuota = Math.max(0, limit - params.usedMessagesToday);

  const segmentMatches = params.candidates.filter((c) =>
    matchesTargetSegment(c, params.segment, now)
  );

  const eligibleRecipients: CampaignAudienceCandidate[] = [];
  const skippedNoConsent: Array<{
    candidate: CampaignAudienceCandidate;
    reason: string;
  }> = [];

  for (const c of segmentMatches) {
    const consent = hasChannelConsent(c, params.channel);
    if (consent.allowed) {
      eligibleRecipients.push(c);
    } else {
      skippedNoConsent.push({
        candidate: c,
        reason: consent.reason ?? "No marketing consent.",
      });
    }
  }

  return {
    segmentMatchesCount: segmentMatches.length,
    eligibleRecipients,
    skippedNoConsent,
    remainingQuota,
    quotaExceeded: eligibleRecipients.length > remainingQuota,
  };
}
