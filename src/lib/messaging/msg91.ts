import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getMsg91Status,
  toMsg91Mobile,
  type Msg91StatusSummary,
} from "./msg91-helpers";

export { getMsg91Status, toMsg91Mobile, type Msg91StatusSummary };

interface Msg91ApiResult {
  ok: boolean;
  message: string;
  requestId?: string;
}

async function parseMsg91Json(res: Response): Promise<{
  type?: string;
  message?: string;
  request_id?: string;
  data?: unknown;
}> {
  try {
    return (await res.json()) as {
      type?: string;
      message?: string;
      request_id?: string;
      data?: unknown;
    };
  } catch {
    return {};
  }
}

/** Sends a 6-digit SMS OTP using MSG91 OTP API v5 (POST /api/v5/otp). */
export async function sendMsg91SmsOtp(params: {
  phoneE164: string;
  otpLength?: number;
  otpExpiryMinutes?: number;
}): Promise<Msg91ApiResult> {
  const authkey = process.env.MSG91_AUTH_KEY?.trim();
  const templateId = process.env.MSG91_OTP_TEMPLATE_ID?.trim();
  if (!authkey || !templateId) {
    return {
      ok: false,
      message:
        "MSG91 SMS OTP is not configured yet (set MSG91_AUTH_KEY and MSG91_OTP_TEMPLATE_ID in environment variables).",
    };
  }

  const mobile = toMsg91Mobile(params.phoneE164);
  const url = new URL("https://control.msg91.com/api/v5/otp");
  url.searchParams.set("template_id", templateId);
  url.searchParams.set("mobile", mobile);
  url.searchParams.set("otp_length", String(params.otpLength ?? 6));
  url.searchParams.set("otp_expiry", String(params.otpExpiryMinutes ?? 10));

  const res = await fetch(url.toString(), {
    method: "POST",
    headers: {
      authkey,
      accept: "application/json",
      "content-type": "application/json",
    },
  });

  const payload = await parseMsg91Json(res);
  // MSG91 can return HTTP 200 with { type: "error" }
  if (!res.ok || payload.type === "error") {
    return {
      ok: false,
      message: payload.message || `MSG91 SMS OTP request failed (${res.status}).`,
    };
  }

  return {
    ok: true,
    message: payload.message || "SMS OTP sent via MSG91.",
    requestId: payload.request_id,
  };
}

/** Verifies a 6-digit SMS OTP using MSG91 OTP Verify API v5 (GET /api/v5/otp/verify). */
export async function verifyMsg91SmsOtp(params: {
  phoneE164: string;
  otp: string;
}): Promise<Msg91ApiResult> {
  const authkey = process.env.MSG91_AUTH_KEY?.trim();
  if (!authkey) {
    return {
      ok: false,
      message: "MSG91_AUTH_KEY is not configured.",
    };
  }

  const mobile = toMsg91Mobile(params.phoneE164);
  const url = new URL("https://control.msg91.com/api/v5/otp/verify");
  url.searchParams.set("otp", params.otp.trim());
  url.searchParams.set("mobile", mobile);

  const res = await fetch(url.toString(), {
    method: "GET",
    headers: {
      authkey,
      accept: "application/json",
    },
  });

  const payload = await parseMsg91Json(res);
  if (!res.ok || payload.type !== "success") {
    return {
      ok: false,
      message: payload.message || "Invalid or expired SMS OTP.",
    };
  }

  return { ok: true, message: payload.message || "Mobile OTP verified." };
}

function buildEmailOtpStorageKey(purpose: "register" | "reset", email: string): string {
  const digest = crypto
    .createHash("sha256")
    .update(`${purpose}:${email.trim().toLowerCase()}`)
    .digest("hex")
    .slice(0, 32);
  return `msg91_email_otp_${digest}`;
}

function hashOtpCode(purpose: string, email: string, otp: string): string {
  const pepper = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "localloop-otp";
  return crypto
    .createHmac("sha256", pepper)
    .update(`${purpose}:${email.trim().toLowerCase()}:${otp.trim()}`)
    .digest("hex");
}

/**
 * Generates a 6-digit OTP, persists a hashed 10-minute challenge in platform_settings,
 * and dispatches it using MSG91 Email API v5 (POST /api/v5/email/send).
 */
export async function sendMsg91EmailOtp(params: {
  purpose: "register" | "reset";
  email: string;
  recipientName?: string;
}): Promise<Msg91ApiResult> {
  const authkey = process.env.MSG91_AUTH_KEY?.trim();
  const domain = process.env.MSG91_EMAIL_DOMAIN?.trim();
  if (!authkey || !domain) {
    return {
      ok: false,
      message:
        "MSG91 Email API is not configured yet (set MSG91_AUTH_KEY and MSG91_EMAIL_DOMAIN).",
    };
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const storageKey = buildEmailOtpStorageKey(params.purpose, params.email);
  const admin = createAdminClient();

  const { error: storeErr } = await admin.from("platform_settings").upsert({
    key: storageKey,
    value: {
      otpHash: hashOtpCode(params.purpose, params.email, otp),
      expiresAt,
      attempts: 0,
    },
    updated_at: new Date().toISOString(),
  });

  if (storeErr) {
    return { ok: false, message: "Could not store Email OTP challenge." };
  }

  const fromEmail =
    process.env.MSG91_EMAIL_FROM?.trim() || `noreply@${domain}`;
  const templateId =
    process.env.MSG91_EMAIL_OTP_TEMPLATE_ID?.trim() || "global_otp";

  const res = await fetch("https://control.msg91.com/api/v5/email/send", {
    method: "POST",
    headers: {
      authkey,
      accept: "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      recipients: [
        {
          to: [
            {
              name: params.recipientName?.trim() || "LocalLoop User",
              email: params.email.trim().toLowerCase(),
            },
          ],
          variables: {
            company_name: "LocalLoop",
            otp,
          },
        },
      ],
      from: {
        name: "LocalLoop",
        email: fromEmail,
      },
      domain,
      template_id: templateId,
    }),
  });

  const payload = await parseMsg91Json(res);
  if (!res.ok || payload.type === "error") {
    return {
      ok: false,
      message: payload.message || `MSG91 Email send failed (${res.status}).`,
    };
  }

  return { ok: true, message: "6-digit Email OTP sent via MSG91." };
}

/** Verifies & consumes an Email OTP challenge previously sent via MSG91 Email API. */
export async function verifyMsg91EmailOtp(params: {
  purpose: "register" | "reset";
  email: string;
  otp: string;
}): Promise<Msg91ApiResult> {
  const storageKey = buildEmailOtpStorageKey(params.purpose, params.email);
  const admin = createAdminClient();
  const { data: row } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", storageKey)
    .maybeSingle();

  const record = row?.value as
    | { otpHash?: string; expiresAt?: string; attempts?: number }
    | undefined;

  if (!record?.otpHash || !record.expiresAt) {
    return { ok: false, message: "No active Email OTP challenge found." };
  }

  if (Date.now() > new Date(record.expiresAt).getTime()) {
    await admin.from("platform_settings").delete().eq("key", storageKey);
    return { ok: false, message: "Email verification code has expired." };
  }

  const attempts = Number(record.attempts ?? 0);
  if (attempts >= 5) {
    await admin.from("platform_settings").delete().eq("key", storageKey);
    return {
      ok: false,
      message: "Too many invalid OTP attempts. Request a new code.",
    };
  }

  const expectedHash = hashOtpCode(params.purpose, params.email, params.otp);
  const valid = crypto.timingSafeEqual(
    Buffer.from(record.otpHash, "utf8"),
    Buffer.from(expectedHash, "utf8")
  );

  if (!valid) {
    await admin
      .from("platform_settings")
      .update({
        value: { ...record, attempts: attempts + 1 },
        updated_at: new Date().toISOString(),
      })
      .eq("key", storageKey);
    return { ok: false, message: "Invalid 6-digit Email OTP." };
  }

  await admin.from("platform_settings").delete().eq("key", storageKey);
  return { ok: true, message: "Email OTP verified." };
}

export interface Msg91CampaignRecipient {
  full_name: string;
  phone_e164: string;
  email: string | null;
  renderedMessage: string;
}

/** Dispatches a bulk SMS campaign using MSG91 Flow API v5 (POST /api/v5/flow/). */
export async function dispatchMsg91SmsCampaign(params: {
  recipients: readonly Msg91CampaignRecipient[];
  businessName: string;
  title: string;
  couponCode: string | null;
}): Promise<{ dispatched: boolean; statusNote: string }> {
  const authkey = process.env.MSG91_AUTH_KEY?.trim();
  const templateId = process.env.MSG91_SMS_TEMPLATE_ID?.trim();
  const sender = process.env.MSG91_SMS_SENDER_ID?.trim();

  if (!authkey || !templateId || !sender) {
    return {
      dispatched: false,
      statusNote:
        "Delivered to LocalLoop Customer Inbox (set MSG91_AUTH_KEY, MSG91_SMS_TEMPLATE_ID & MSG91_SMS_SENDER_ID for live SMS)",
    };
  }

  const recipients = params.recipients.map((r) => ({
    mobiles: toMsg91Mobile(r.phone_e164),
    customer_name: r.full_name,
    business_name: params.businessName,
    message: r.renderedMessage,
    coupon_code: params.couponCode ?? "NONE",
    var1: r.full_name,
    var2: r.renderedMessage,
  }));

  const res = await fetch("https://control.msg91.com/api/v5/flow/", {
    method: "POST",
    headers: {
      authkey,
      accept: "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      template_id: templateId,
      sender,
      short_url: "1",
      recipients,
    }),
  });

  const payload = await parseMsg91Json(res);
  if (!res.ok || payload.type === "error") {
    return {
      dispatched: false,
      statusNote: `Delivered to Customer Inbox; MSG91 SMS gateway returned: ${payload.message || res.status}`,
    };
  }

  return {
    dispatched: true,
    statusNote: "Dispatched via MSG91 SMS Flow v5 + Customer Inbox",
  };
}

/** Dispatches bulk WhatsApp template alerts using MSG91 WhatsApp v5 Bulk API. */
export async function dispatchMsg91WhatsAppCampaign(params: {
  recipients: readonly Msg91CampaignRecipient[];
  businessName: string;
  title: string;
  couponCode: string | null;
}): Promise<{ dispatched: boolean; statusNote: string }> {
  const authkey = process.env.MSG91_AUTH_KEY?.trim();
  const integratedNumber = process.env.MSG91_WHATSAPP_NUMBER?.trim();
  const templateName = process.env.MSG91_WHATSAPP_TEMPLATE_NAME?.trim();

  if (!authkey || !integratedNumber || !templateName) {
    return {
      dispatched: false,
      statusNote:
        "Delivered to LocalLoop Customer Inbox (set MSG91_AUTH_KEY, MSG91_WHATSAPP_NUMBER & MSG91_WHATSAPP_TEMPLATE_NAME for live WhatsApp)",
    };
  }

  const res = await fetch(
    "https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/",
    {
      method: "POST",
      headers: {
        authkey,
        accept: "application/json",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        integrated_number: integratedNumber,
        content_type: "template",
        payload: {
          messaging_product: "whatsapp",
          type: "template",
          template: {
            name: templateName,
            language: {
              code: process.env.MSG91_WHATSAPP_LANG?.trim() || "en",
              policy: "deterministic",
            },
            ...(process.env.MSG91_WHATSAPP_NAMESPACE?.trim()
              ? { namespace: process.env.MSG91_WHATSAPP_NAMESPACE.trim() }
              : {}),
            to_and_components: params.recipients.map((r) => ({
              to: [toMsg91Mobile(r.phone_e164)],
              components: {
                body_1: { type: "text", value: r.full_name },
                body_2: { type: "text", value: r.renderedMessage },
              },
            })),
          },
        },
      }),
    }
  );

  const payload = await parseMsg91Json(res);
  if (!res.ok || payload.type === "error") {
    return {
      dispatched: false,
      statusNote: `Delivered to Customer Inbox; MSG91 WhatsApp returned: ${payload.message || res.status}`,
    };
  }

  return {
    dispatched: true,
    statusNote: "Dispatched via MSG91 WhatsApp API v5 + Customer Inbox",
  };
}

/** Dispatches promotional / transactional emails via MSG91 Email API v5. */
export async function dispatchMsg91EmailCampaign(params: {
  recipients: readonly Msg91CampaignRecipient[];
  businessName: string;
  title: string;
  couponCode: string | null;
}): Promise<{ dispatched: boolean; statusNote: string }> {
  const authkey = process.env.MSG91_AUTH_KEY?.trim();
  const domain = process.env.MSG91_EMAIL_DOMAIN?.trim();
  const templateId = process.env.MSG91_EMAIL_CAMPAIGN_TEMPLATE_ID?.trim();

  if (!authkey || !domain || !templateId) {
    return {
      dispatched: false,
      statusNote:
        "Delivered to LocalLoop Customer Inbox (set MSG91_AUTH_KEY, MSG91_EMAIL_DOMAIN & MSG91_EMAIL_CAMPAIGN_TEMPLATE_ID for live Email)",
    };
  }

  const emailRecipients = params.recipients.filter((r) => Boolean(r.email));
  if (emailRecipients.length === 0) {
    return {
      dispatched: false,
      statusNote: "Delivered to Customer Inbox (recipients had no email address)",
    };
  }

  const fromEmail =
    process.env.MSG91_EMAIL_FROM?.trim() || `offers@${domain}`;

  const res = await fetch("https://control.msg91.com/api/v5/email/send", {
    method: "POST",
    headers: {
      authkey,
      accept: "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      recipients: emailRecipients.map((r) => ({
        to: [{ name: r.full_name, email: r.email! }],
        variables: {
          customer_name: r.full_name,
          business_name: params.businessName,
          title: params.title,
          message: r.renderedMessage,
          coupon_code: params.couponCode ?? "",
        },
      })),
      from: { name: params.businessName, email: fromEmail },
      domain,
      template_id: templateId,
    }),
  });

  const payload = await parseMsg91Json(res);
  if (!res.ok || payload.type === "error") {
    return {
      dispatched: false,
      statusNote: `Delivered to Customer Inbox; MSG91 Email returned: ${payload.message || res.status}`,
    };
  }

  return {
    dispatched: true,
    statusNote: "Dispatched via MSG91 Email API v5 + Customer Inbox",
  };
}
