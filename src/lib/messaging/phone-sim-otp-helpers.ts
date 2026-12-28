import crypto from "node:crypto";

export type SimOtpPurpose = "register" | "login" | "reset";

export interface PhoneSimGatewayConfig {
  isConfigured: boolean;
  provider: "sms-gate" | "traccar" | "unconfigured";
  url: string;
  senderPhone: string;
}

export interface WhatsAppOtpGatewayConfig {
  isConfigured: boolean;
  provider:
    | "openwa_otp"
    | "webhook"
    | "meta_cloud"
    | "msg91"
    | "bridge_queue"
    | "unconfigured";
  label: string;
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
    provider: "unconfigured",
    url: "",
    senderPhone: DEFAULT_SENDER_PHONE,
  };
}

export function getWhatsAppOtpGatewayConfig(): WhatsAppOtpGatewayConfig {
  if (
    process.env.OPENWA_API_URL?.trim() &&
    process.env.OPENWA_API_KEY?.trim()
  ) {
    return {
      isConfigured: true,
      provider: "openwa_otp",
      label: "OpenWA-OTP WhatsApp Gateway",
    };
  }

  if (process.env.WHATSAPP_GATEWAY_URL?.trim()) {
    return {
      isConfigured: true,
      provider: "webhook",
      label: "Automated WhatsApp Gateway",
    };
  }

  if (
    process.env.WHATSAPP_CLOUD_ACCESS_TOKEN?.trim() &&
    process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID?.trim()
  ) {
    return {
      isConfigured: true,
      provider: "meta_cloud",
      label: "Meta WhatsApp Cloud API",
    };
  }

  const msg91Key = process.env.MSG91_AUTH_KEY?.trim();
  const msg91WaNum = process.env.MSG91_WHATSAPP_NUMBER?.trim();
  const msg91WaTpl =
    process.env.MSG91_WHATSAPP_OTP_TEMPLATE_NAME?.trim() ||
    process.env.MSG91_WHATSAPP_TEMPLATE_NAME?.trim();

  if (msg91Key && msg91WaNum && msg91WaTpl) {
    return {
      isConfigured: true,
      provider: "msg91",
      label: "MSG91 WhatsApp API",
    };
  }

  if (process.env.WHATSAPP_BRIDGE_SECRET?.trim()) {
    return {
      isConfigured: true,
      provider: "bridge_queue",
      label: "LocalLoop WhatsApp Agent Bridge",
    };
  }

  return {
    isConfigured: false,
    provider: "unconfigured",
    label: "Not configured",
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
  return `LocalLoop ${label} OTP is ${params.otp}. Valid for 10 mins.`;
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

export interface OtpAuditSearchable {
  purpose: string;
  maskedPhone: string;
  smsSent: boolean;
  whatsappSent: boolean;
  statusNote: string;
}

export function filterOtpLogs<T extends OtpAuditSearchable>(
  logs: T[],
  query: string,
  purposeFilter: "all" | SimOtpPurpose = "all"
): T[] {
  const q = query.trim().toLowerCase();
  return logs.filter((item) => {
    if (purposeFilter !== "all" && item.purpose !== purposeFilter) {
      return false;
    }
    if (!q) return true;
    const smsText = item.smsSent ? "sms sent" : "sms off";
    const waText = item.whatsappSent ? "whatsapp sent" : "whatsapp off";
    const haystack =
      `${item.maskedPhone} ${item.purpose} ${item.statusNote} ${smsText} ${waText}`.toLowerCase();
    return haystack.includes(q);
  });
}
