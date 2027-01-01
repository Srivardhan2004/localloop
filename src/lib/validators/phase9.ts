import { z } from "zod";

export const campaignTypeEnum = z.enum([
  "discount_coupon",
  "festival_offer",
  "birthday_offer",
  "clearance_offer",
  "appointment_reminder",
  "renewal_reminder",
  "loyalty_reward",
  "reengagement",
]);

export const campaignChannelEnum = z.enum([
  "in_app",
  "whatsapp",
  "sms",
  "email",
  "all",
]);

export const campaignSegmentEnum = z.enum([
  "all_opted_in",
  "new",
  "regular",
  "returning",
  "frequent",
  "high_value",
  "inactive",
  "birthday_month",
]);

export const createCampaignSchema = z.object({
  title: z.string().trim().min(2, "Campaign title must be at least 2 characters.").max(120),
  campaignType: campaignTypeEnum,
  channel: campaignChannelEnum.default("in_app"),
  targetSegment: campaignSegmentEnum.default("all_opted_in"),
  couponId: z.string().uuid().optional().nullable(),
  couponCode: z.string().trim().max(40).optional().nullable(),
  templateKey: z.string().trim().max(60).optional().nullable(),
  messageBody: z
    .string()
    .trim()
    .min(5, "Message text must be at least 5 characters.")
    .max(800, "Message text must be under 800 characters."),
});

export const customerNotificationActionSchema = z.object({
  notificationId: z.string().uuid("Valid notification ID is required."),
  action: z.enum(["mark_read", "unsubscribe_business"]),
});
