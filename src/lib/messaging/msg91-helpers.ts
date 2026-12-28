export interface Msg91StatusSummary {
  hasAuthKey: boolean;
  smsOtpConfigured: boolean;
  phoneSimGatewayConfigured: boolean;
  whatsappOtpConfigured: boolean;
  smsOtpReady: boolean;
  emailOtpConfigured: boolean;
  smsCampaignConfigured: boolean;
  emailCampaignConfigured: boolean;
  whatsappCampaignConfigured: boolean;
}

export function getMsg91Status(): Msg91StatusSummary {
  const hasAuthKey = Boolean(process.env.MSG91_AUTH_KEY?.trim());
  const smsOtpConfigured =
    hasAuthKey && Boolean(process.env.MSG91_OTP_TEMPLATE_ID?.trim());
  const phoneSimGatewayConfigured =
    (Boolean(process.env.SMS_GATEWAY_USERNAME?.trim()) &&
      Boolean(process.env.SMS_GATEWAY_PASSWORD?.trim())) ||
    (Boolean(process.env.SMS_GATEWAY_URL?.trim()) &&
      Boolean(process.env.SMS_GATEWAY_TOKEN?.trim()));
  const whatsappOtpConfigured =
    (Boolean(process.env.OPENWA_API_URL?.trim()) &&
      Boolean(process.env.OPENWA_API_KEY?.trim())) ||
    Boolean(process.env.WHATSAPP_GATEWAY_URL?.trim()) ||
    Boolean(process.env.WHATSAPP_BRIDGE_SECRET?.trim()) ||
    (Boolean(process.env.WHATSAPP_CLOUD_ACCESS_TOKEN?.trim()) &&
      Boolean(process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID?.trim())) ||
    (hasAuthKey &&
      Boolean(process.env.MSG91_WHATSAPP_NUMBER?.trim()) &&
      Boolean(
        process.env.MSG91_WHATSAPP_OTP_TEMPLATE_NAME?.trim() ||
          process.env.MSG91_WHATSAPP_TEMPLATE_NAME?.trim()
      ));
  const smsOtpReady =
    smsOtpConfigured || phoneSimGatewayConfigured || whatsappOtpConfigured;
  const emailOtpConfigured =
    hasAuthKey && Boolean(process.env.MSG91_EMAIL_DOMAIN?.trim());
  const smsCampaignConfigured =
    hasAuthKey &&
    Boolean(process.env.MSG91_SMS_TEMPLATE_ID?.trim()) &&
    Boolean(process.env.MSG91_SMS_SENDER_ID?.trim());
  const emailCampaignConfigured =
    hasAuthKey &&
    Boolean(process.env.MSG91_EMAIL_DOMAIN?.trim()) &&
    Boolean(process.env.MSG91_EMAIL_CAMPAIGN_TEMPLATE_ID?.trim());
  const whatsappCampaignConfigured =
    hasAuthKey &&
    Boolean(process.env.MSG91_WHATSAPP_NUMBER?.trim()) &&
    Boolean(process.env.MSG91_WHATSAPP_TEMPLATE_NAME?.trim());

  return {
    hasAuthKey,
    smsOtpConfigured,
    phoneSimGatewayConfigured,
    whatsappOtpConfigured,
    smsOtpReady,
    emailOtpConfigured,
    smsCampaignConfigured,
    emailCampaignConfigured,
    whatsappCampaignConfigured,
  };
}

/** Converts +919876543210 or 9876543210 into MSG91 international format 919876543210. */
export function toMsg91Mobile(phoneE164: string): string {
  const digits = phoneE164.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) {
    return `91${digits.slice(1)}`;
  }
  return digits;
}
