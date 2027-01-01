import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getMsg91Status,
  toMsg91Mobile,
  type Msg91StatusSummary,
} from "./msg91-helpers";
import {
  getPhoneSimGatewayConfig,
  sendPhoneSimTextMessage,
  sendWhatsAppGatewayTextMessage,
} from "./phone-sim-otp";
import {
  buildWelcomingReceiptEmailHtml,
  escapeHtml,
  sendTransactionalEmail,
} from "./email";
import { dispatchVendorWhatsAppInvoice } from "@/lib/whatsapp/dispatch-invoice";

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
  otp?: string;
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
  if (params.otp) {
    url.searchParams.set("otp", params.otp);
  }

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

function buildEmailOtpStorageKey(
  purpose: "register" | "reset" | "login",
  email: string
): string {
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
  purpose: "register" | "reset" | "login";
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
  purpose: "register" | "reset" | "login";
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
    if (getPhoneSimGatewayConfig().isConfigured) {
      let sentCount = 0;
      for (const r of params.recipients) {
        const res = await sendPhoneSimTextMessage({
          phoneE164: r.phone_e164,
          messageText: r.renderedMessage,
        });
        if (res.ok) sentCount += 1;
      }
      if (sentCount > 0) {
        return {
          dispatched: true,
          statusNote: `Sent ${sentCount}/${params.recipients.length} SMS via owner Phone SIM (+918919655002) + Customer Inbox`,
        };
      }
    }
    return {
      dispatched: false,
      statusNote:
        "Delivered to LocalLoop Customer Inbox (connect SMSGate or MSG91 DLT keys for live SMS)",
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

/**
 * Dispatches bulk WhatsApp offer/alert campaigns via MSG91 OR the vendor's own
 * connected WhatsApp session (Option A linked device / Option B Cloud API).
 */
export async function dispatchMsg91WhatsAppCampaign(params: {
  businessId?: string;
  recipients: readonly Msg91CampaignRecipient[];
  businessName: string;
  title: string;
  couponCode: string | null;
}): Promise<{ dispatched: boolean; statusNote: string }> {
  const authkey = process.env.MSG91_AUTH_KEY?.trim();
  const integratedNumber = process.env.MSG91_WHATSAPP_NUMBER?.trim();
  const templateName = process.env.MSG91_WHATSAPP_TEMPLATE_NAME?.trim();

  if (!authkey || !integratedNumber || !templateName) {
    if (params.businessId) {
      let queuedOrSent = 0;
      let lastNote = "";
      for (const r of params.recipients) {
        const res = await dispatchVendorWhatsAppInvoice({
          vendorId: params.businessId,
          billId: `OFFER-${Date.now()}-${r.phone_e164.slice(-4)}`,
          customerName: r.full_name,
          customerPhoneE164: r.phone_e164,
          invoiceUrl: process.env.NEXT_PUBLIC_APP_URL || "https://localloop-two-red.vercel.app/customer",
          messageText: r.renderedMessage,
          consentGranted: true,
          forceResend: true,
          allowPlatformFallback: true,
        });
        if (res.sent) {
          queuedOrSent += 1;
          lastNote = res.note;
        }
      }
      if (queuedOrSent > 0) {
        return {
          dispatched: true,
          statusNote: `Sent ${queuedOrSent}/${params.recipients.length} WhatsApp offer(s) via ${lastNote || "Vendor WhatsApp"} + Customer Inbox`,
        };
      }
    }

    return {
      dispatched: false,
      statusNote:
        "Delivered to LocalLoop Customer Inbox (connect Vendor WhatsApp in /vendor/settings or configure MSG91 WhatsApp for live WhatsApp)",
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

/** Dispatches promotional / transactional emails via MSG91 Email API v5 or Resend. */
export async function dispatchMsg91EmailCampaign(params: {
  recipients: readonly Msg91CampaignRecipient[];
  businessName: string;
  title: string;
  couponCode: string | null;
}): Promise<{ dispatched: boolean; statusNote: string }> {
  const emailRecipients = params.recipients.filter((r) => Boolean(r.email));
  if (emailRecipients.length === 0) {
    return {
      dispatched: false,
      statusNote: "Delivered to Customer Inbox (recipients had no email address)",
    };
  }

  const authkey = process.env.MSG91_AUTH_KEY?.trim();
  const domain = process.env.MSG91_EMAIL_DOMAIN?.trim();
  const templateId = process.env.MSG91_EMAIL_CAMPAIGN_TEMPLATE_ID?.trim();

  if (authkey && domain && templateId) {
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
    if (res.ok && payload.type !== "error") {
      return {
        dispatched: true,
        statusNote: "Dispatched via MSG91 Email API v5 + Customer Inbox",
      };
    }
  }

  let deliveredCount = 0;
  let lastNote = "";
  const sampleRecipients = emailRecipients.slice(0, 25);
  for (const r of sampleRecipients) {
    const couponLine = params.couponCode
      ? `<p style="margin:12px 0;padding:10px 14px;background:#fef3c7;border-radius:8px;font-weight:700;color:#92400e;">Use Coupon Code: ${escapeHtml(params.couponCode)}</p>`
      : "";
    const emailRes = await sendTransactionalEmail({
      to: r.email!,
      toName: r.full_name,
      fromName: params.businessName,
      subject: `${params.title} — ${params.businessName}`,
      text: `${params.title}\n\n${r.renderedMessage}`,
      html: `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;"><p style="font-size:11px;font-weight:700;text-transform:uppercase;color:#2563eb;margin:0 0 6px;">${escapeHtml(params.businessName)} · Exclusive Offer</p><h2 style="margin:0 0 12px;">${escapeHtml(params.title)}</h2><p style="font-size:14px;line-height:1.6;color:#1e293b;">${escapeHtml(r.renderedMessage)}</p>${couponLine}<p style="font-size:11px;color:#64748b;margin-top:20px;">Sent via LocalLoop</p></div>`,
    });
    if (emailRes.ok) deliveredCount += 1;
    lastNote = emailRes.note;
  }

  if (deliveredCount > 0) {
    return {
      dispatched: true,
      statusNote: `Dispatched Email to ${deliveredCount}/${emailRecipients.length} customer(s) + Customer Inbox`,
    };
  }

  return {
    dispatched: false,
    statusNote:
      lastNote ||
      "Delivered to LocalLoop Customer Inbox (add RESEND_API_KEY or MSG91 Email env vars for live Email)",
  };
}

export interface TransactionalReceiptResult {
  sent: boolean;
  channel: string;
  statusNote: string;
}

/**
 * Automatically sends a welcoming transactional digital receipt link to the customer's
 * mobile number / email via SMS, WhatsApp, and/or Email.
 */
export async function sendTransactionalReceiptMessage(params: {
  businessId?: string;
  phoneE164?: string;
  email?: string;
  customerName: string;
  businessName: string;
  billNumber: string;
  totalAmount: number;
  discountAmount: number;
  paymentMethod: string;
  receiptUrl: string;
  itemsSummary?: string;
  loyaltyText?: string;
  customMessage?: string;
  consentGranted?: boolean;
  forceResend?: boolean;
  channels?: { sms?: boolean; whatsapp?: boolean; email?: boolean };
}): Promise<TransactionalReceiptResult> {
  const hasPhone = Boolean(params.phoneE164?.trim());
  const sendSms = (params.channels?.sms ?? true) && hasPhone;
  const sendWhatsapp = (params.channels?.whatsapp ?? true) && hasPhone;
  const cleanEmail = params.email?.trim().toLowerCase() ?? "";
  const sendEmail =
    Boolean(params.channels?.email) && Boolean(cleanEmail && cleanEmail.includes("@"));
  const authkey = process.env.MSG91_AUTH_KEY?.trim();
  const mobile = hasPhone ? toMsg91Mobile(params.phoneE164!) : "";
  const amountLabel = `₹${params.totalAmount.toLocaleString("en-IN")}`;
  const savingsSuffix =
    params.discountAmount > 0
      ? ` (Saved ₹${params.discountAmount.toLocaleString("en-IN")})`
      : "";
  const customNote = params.customMessage?.trim() ?? "";
  const customNoteSuffix = customNote ? ` Note: ${customNote}` : "";
  const summaryText = `Thank you for visiting ${params.businessName}! Bill ${params.billNumber}: Paid ${amountLabel} via ${params.paymentMethod.toUpperCase()}${savingsSuffix}.${customNoteSuffix} Receipt: ${params.receiptUrl}`;
  const whatsappText = [
    `*Thank you for shopping at ${params.businessName}!*`,
    `Bill *${params.billNumber}* · ${params.customerName || "Valued Customer"}`,
    params.itemsSummary ? `Items: ${params.itemsSummary}` : "",
    `Total Paid: *${amountLabel}* (${params.paymentMethod.toUpperCase()})${savingsSuffix}`,
    params.loyaltyText ? `Loyalty: ${params.loyaltyText}` : "",
    customNote ? `Message: ${customNote}` : "",
    `View / Print Receipt: ${params.receiptUrl}`,
  ]
    .filter(Boolean)
    .join("\n");

  if (!sendSms && !sendWhatsapp && !sendEmail) {
    return {
      sent: false,
      channel: "inbox_only",
      statusNote: "Saved to Customer Inbox (add phone or email to dispatch live receipt)",
    };
  }

  const runEmailDispatch = async (): Promise<{ ok: boolean; note: string }> => {
    if (!sendEmail) return { ok: false, note: "" };
    const res = await sendTransactionalEmail({
      to: cleanEmail,
      toName: params.customerName || "Customer",
      fromName: params.businessName,
      subject: `Receipt ${params.billNumber} from ${params.businessName} (${amountLabel})`,
      text: `${whatsappText}\n\nOpen receipt: ${params.receiptUrl}`,
      html: buildWelcomingReceiptEmailHtml({
        businessName: params.businessName,
        customerName: params.customerName || "Valued Customer",
        billNumber: params.billNumber,
        totalAmount: params.totalAmount,
        discountAmount: params.discountAmount,
        paymentMethod: params.paymentMethod,
        itemsSummary: params.itemsSummary || "",
        receiptUrl: params.receiptUrl,
        customMessage: customNote,
        loyaltyText: params.loyaltyText,
      }),
    });
    return { ok: res.ok, note: res.note };
  };

  const runWhatsAppDispatch = async (): Promise<{ ok: boolean; note: string }> => {
    if (!sendWhatsapp) return { ok: false, note: "" };
    if (params.businessId && params.phoneE164) {
      const vendorResult = await dispatchVendorWhatsAppInvoice({
        vendorId: params.businessId,
        billId: params.billNumber,
        customerName: params.customerName,
        customerPhoneE164: params.phoneE164,
        invoiceUrl: params.receiptUrl,
        messageText: whatsappText,
        consentGranted: params.consentGranted,
        forceResend: params.forceResend,
        allowPlatformFallback: false,
      });
      if (vendorResult.handled) {
        return { ok: vendorResult.sent, note: vendorResult.note };
      }
    }

    if (
      (process.env.OPENWA_API_URL?.trim() &&
        process.env.OPENWA_API_KEY?.trim()) ||
      process.env.WHATSAPP_GATEWAY_URL?.trim() ||
      process.env.WHATSAPP_BRIDGE_SECRET?.trim() ||
      (process.env.WHATSAPP_CLOUD_ACCESS_TOKEN?.trim() &&
        process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID?.trim())
    ) {
      return sendWhatsAppGatewayTextMessage({
        phoneE164: params.phoneE164!,
        messageText: whatsappText,
        vendorId: params.businessId ?? null,
        billId: params.billNumber,
      });
    }
    return { ok: false, note: "" };
  };

  if (!authkey) {
    const [simRes, waRes, emailRes] = await Promise.all([
      sendSms && getPhoneSimGatewayConfig().isConfigured
        ? sendPhoneSimTextMessage({
            phoneE164: params.phoneE164!,
            messageText: summaryText,
          })
        : Promise.resolve({ ok: false, note: "" }),
      runWhatsAppDispatch(),
      runEmailDispatch(),
    ]);

    if (simRes.ok || waRes.ok || emailRes.ok) {
      const deliveredParts = [
        waRes.ok ? "whatsapp" : "",
        simRes.ok ? "sms" : "",
        emailRes.ok ? "email" : "",
      ].filter(Boolean);
      const notes = [
        simRes.ok ? simRes.note : sendSms && simRes.note ? `SMS: ${simRes.note}` : "",
        waRes.ok ? waRes.note : sendWhatsapp && waRes.note ? `WA: ${waRes.note}` : "",
        emailRes.ok ? emailRes.note : sendEmail && emailRes.note ? `Email: ${emailRes.note}` : "",
      ].filter(Boolean);
      return {
        sent: true,
        channel: deliveredParts.join("+") || "inbox_only",
        statusNote: `Customer Inbox + ${notes.join(" · ")}`,
      };
    }

    const failReasons = [
      sendSms && simRes.note ? `SMS: ${simRes.note}` : "",
      sendWhatsapp && waRes.note ? `WhatsApp: ${waRes.note}` : "",
      sendEmail && emailRes.note ? `Email: ${emailRes.note}` : "",
    ].filter(Boolean);

    return {
      sent: false,
      channel: "inbox_only",
      statusNote:
        failReasons.length > 0
          ? `Saved to Customer Inbox (${failReasons.join(" · ")})`
          : "Delivered to Customer Inbox (connect SMSGate / WhatsApp Bridge / Resend Email)",
    };
  }

  let whatsappSent = false;
  let smsSent = false;
  const notes: string[] = [];

  // 1. Automatic WhatsApp Receipt Dispatch (if WhatsApp integrated number + template configured)
  const integratedNumber = process.env.MSG91_WHATSAPP_NUMBER?.trim();
  const waTemplateName =
    process.env.MSG91_WHATSAPP_RECEIPT_TEMPLATE_NAME?.trim() ||
    process.env.MSG91_WHATSAPP_TEMPLATE_NAME?.trim();

  if (sendWhatsapp && integratedNumber && waTemplateName) {
    try {
      const waRes = await fetch(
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
                name: waTemplateName,
                language: {
                  code: process.env.MSG91_WHATSAPP_LANG?.trim() || "en",
                  policy: "deterministic",
                },
                ...(process.env.MSG91_WHATSAPP_NAMESPACE?.trim()
                  ? { namespace: process.env.MSG91_WHATSAPP_NAMESPACE.trim() }
                  : {}),
                to_and_components: [
                  {
                    to: [mobile],
                    components: {
                      body_1: { type: "text", value: params.customerName || "Customer" },
                      body_2: { type: "text", value: summaryText },
                    },
                  },
                ],
              },
            },
          }),
        }
      );
      const waPayload = await parseMsg91Json(waRes);
      if (waRes.ok && waPayload.type !== "error") {
        whatsappSent = true;
        notes.push("WhatsApp receipt sent");
      } else {
        notes.push(`WhatsApp: ${waPayload.message || waRes.status}`);
      }
    } catch {
      notes.push("WhatsApp gateway unreachable");
    }
  }

  // 2. Automatic SMS Receipt Dispatch (if SMS template + sender ID configured)
  const smsTemplateId =
    process.env.MSG91_SMS_RECEIPT_TEMPLATE_ID?.trim() ||
    process.env.MSG91_SMS_TEMPLATE_ID?.trim();
  const smsSender = process.env.MSG91_SMS_SENDER_ID?.trim();

  if (sendSms && smsTemplateId && smsSender) {
    try {
      const smsRes = await fetch("https://control.msg91.com/api/v5/flow/", {
        method: "POST",
        headers: {
          authkey,
          accept: "application/json",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          template_id: smsTemplateId,
          sender: smsSender,
          short_url: "1",
          recipients: [
            {
              mobiles: mobile,
              customer_name: params.customerName || "Customer",
              business_name: params.businessName,
              bill_number: params.billNumber,
              amount: amountLabel,
              receipt_url: params.receiptUrl,
              message: summaryText,
              var1: params.customerName || "Customer",
              var2: summaryText,
            },
          ],
        }),
      });
      const smsPayload = await parseMsg91Json(smsRes);
      if (smsRes.ok && smsPayload.type !== "error") {
        smsSent = true;
        notes.push("SMS receipt sent");
      } else {
        notes.push(`SMS: ${smsPayload.message || smsRes.status}`);
      }
    } catch {
      notes.push("SMS gateway unreachable");
    }
  }

  const [simRes, waRes, emailRes] = await Promise.all([
    sendSms && !smsSent && getPhoneSimGatewayConfig().isConfigured
      ? sendPhoneSimTextMessage({
          phoneE164: params.phoneE164!,
          messageText: summaryText,
        })
      : Promise.resolve({ ok: false, note: "" }),
    !whatsappSent ? runWhatsAppDispatch() : Promise.resolve({ ok: false, note: "" }),
    runEmailDispatch(),
  ]);

  if (simRes.ok) {
    smsSent = true;
    notes.push(simRes.note);
  } else if (sendSms && !smsSent && simRes.note) {
    notes.push(`SMS: ${simRes.note}`);
  }

  if (waRes.ok) {
    whatsappSent = true;
    notes.push(waRes.note);
  } else if (sendWhatsapp && !whatsappSent && waRes.note) {
    notes.push(`WhatsApp: ${waRes.note}`);
  }

  const emailSent = emailRes.ok;
  if (emailRes.ok) {
    notes.push(emailRes.note);
  } else if (sendEmail && emailRes.note) {
    notes.push(`Email: ${emailRes.note}`);
  }

  const deliveredParts = [
    whatsappSent ? "whatsapp" : "",
    smsSent ? "sms" : "",
    emailSent ? "email" : "",
  ].filter(Boolean);

  return {
    sent: whatsappSent || smsSent || emailSent,
    channel: deliveredParts.join("+") || "inbox_only",
    statusNote:
      notes.length > 0
        ? `Customer Inbox + ${notes.join(" · ")}`
        : "Delivered to Customer Inbox (add SMSGate / WhatsApp Bridge / Resend Email for automatic delivery)",
  };
}
