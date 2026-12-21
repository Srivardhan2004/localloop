import crypto from "node:crypto";

export type SimOtpPurpose = "register" | "login" | "reset";

export interface PhoneSimGatewayConfig {
  isConfigured: boolean;
  provider: "sms-gate" | "traccar" | "outbox";
  url: string;
  senderPhone: string;
}

const DEFAULT_SENDER_PHONE = "+918919655002";

export function getPhoneSimGatewayConfig(): PhoneSimGatewayConfig {
  const providerRaw = (process.env.SMS_GATEWAY_PROVIDER ?? "").trim().toLowerCase();
  const customUrl = process.env.SMS_GATEWAY_URL?.trim();
  const username = process.env.SMS_GATEWAY_USERNAME?.trim();
  const password = process.env.SMS_GATEWAY_PASSWORD?.trim();
  const token = process.env.SMS_GATEWAY_TOKEN?.trim();

  if (providerRaw === "traccar" && customUrl && token) {
    return {
      isConfigured: true,
      provider: "traccar",
      url: customUrl,
      senderPhone: DEFAULT_SENDER_PHONE,
    };
  }

  if (username && password) {
    return {
      isConfigured: true,
      provider: "sms-gate",
      url: customUrl || "https://api.sms-gate.app/3rdparty/v1/messages",
      senderPhone: DEFAULT_SENDER_PHONE,
    };
  }

  return {
    isConfigured: false,
    provider: "outbox",
    url: "",
    senderPhone: DEFAULT_SENDER_PHONE,
  };
}

export function buildPhoneSimOtpText(params: {
  purpose: SimOtpPurpose;
  otp: string;
}): string {
  const label =
    params.purpose === "register"
      ? "signup"
      : params.purpose === "reset"
        ? "password reset"
        : "login";
  return `Your LocalLoop ${label} verification code is ${params.otp} (valid 10 mins). Do not share this code.`;
}

export function buildPhoneSimStorageKey(
  purpose: SimOtpPurpose,
  phoneE164: string
): string {
  const digest = crypto
    .createHash("sha256")
    .update(`sim-otp:${purpose}:${phoneE164.trim()}`)
    .digest("hex")
    .slice(0, 32);
  return `phone_sim_otp_${digest}`;
}

export function hashPhoneSimOtp(
  purpose: SimOtpPurpose,
  phoneE164: string,
  otp: string
): string {
  const pepper =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "localloop-sim-otp";
  return crypto
    .createHmac("sha256", pepper)
    .update(`${purpose}:${phoneE164.trim()}:${otp.trim()}`)
    .digest("hex");
}
