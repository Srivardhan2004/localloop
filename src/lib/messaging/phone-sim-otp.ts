import crypto from "node:crypto";
import { EXCLUSIVE_SUPER_ADMIN_PHONE } from "@/lib/auth/super-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  escapeHtml,
  getEmailGatewayStatus,
  sendTransactionalEmail,
} from "./email";
import { toMsg91Mobile } from "./msg91-helpers";
import {
  buildPhoneSimOtpText,
  buildPhoneSimStorageKey,
  getPhoneSimGatewayConfig,
  getWhatsAppOtpGatewayConfig,
  hashPhoneSimOtp,
  type PhoneSimGatewayConfig,
  type SimOtpPurpose,
  type WhatsAppOtpGatewayConfig,
} from "./phone-sim-otp-helpers";

export {
  buildPhoneSimOtpText,
  buildPhoneSimStorageKey,
  getPhoneSimGatewayConfig,
  getWhatsAppOtpGatewayConfig,
  hashPhoneSimOtp,
  type PhoneSimGatewayConfig,
  type SimOtpPurpose,
  type WhatsAppOtpGatewayConfig,
};

export interface AutomatedOtpChannelResult {
  smsSent: boolean;
  whatsappSent: boolean;
  smsNote: string;
  whatsappNote: string;
}

export interface AutomatedOtpDispatchLog {
  id: string;
  purpose: SimOtpPurpose;
  maskedPhone: string;
  smsSent: boolean;
  whatsappSent: boolean;
  statusNote: string;
  createdAt: string;
}

export interface WhatsAppBridgeQueueItem {
  id: string;
  vendorId?: string | null;
  billId?: string | null;
  phoneE164: string;
  messageText: string;
  kind: "otp" | "receipt" | "campaign";
  createdAt: string;
  expiresAt: string;
}

const DISPATCH_LOG_KEY = "auto_otp_dispatch_log";
const WHATSAPP_BRIDGE_QUEUE_KEY = "whatsapp_bridge_queue";
const WHATSAPP_BRIDGE_HEARTBEAT_KEY = "whatsapp_bridge_heartbeat";

async function enqueueWhatsAppBridgeMessage(params: {
  phoneE164: string;
  messageText: string;
  kind: "otp" | "receipt" | "campaign";
  vendorId?: string | null;
  billId?: string | null;
}): Promise<{ ok: boolean; note: string }> {
  try {
    const admin = createAdminClient();
    const { data: row } = await admin
      .from("platform_settings")
      .select("value")
      .eq("key", WHATSAPP_BRIDGE_QUEUE_KEY)
      .maybeSingle();

    const nowMs = Date.now();
    const existing = Array.isArray(row?.value)
      ? (row.value as WhatsAppBridgeQueueItem[]).filter(
          (item) => new Date(item.expiresAt).getTime() > nowMs
        )
      : [];

    // Prevent duplicate queue jobs for the same vendorId + billId
    if (
      params.vendorId &&
      params.billId &&
      existing.some(
        (item) =>
          item.vendorId === params.vendorId && item.billId === params.billId
      )
    ) {
      return {
        ok: true,
        note: "Receipt already queued for Vendor WhatsApp",
      };
    }

    const ttlMs = params.kind === "otp" ? 10 * 60 * 1000 : 60 * 60 * 1000;
    const nextItem: WhatsAppBridgeQueueItem = {
      id: crypto.randomUUID(),
      vendorId: params.vendorId ?? null,
      billId: params.billId ?? null,
      phoneE164: params.phoneE164,
      messageText: params.messageText,
      kind: params.kind,
      createdAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + ttlMs).toISOString(),
    };

    const { error } = await admin.from("platform_settings").upsert({
      key: WHATSAPP_BRIDGE_QUEUE_KEY,
      value: [...existing, nextItem].slice(-100),
      updated_at: new Date(nowMs).toISOString(),
    });

    if (error) {
      return { ok: false, note: "Could not enqueue WhatsApp Bridge job" };
    }

    return {
      ok: true,
      note: "WhatsApp dispatched to LocalLoop Agent Bridge",
    };
  } catch {
    return { ok: false, note: "WhatsApp Bridge queue unavailable" };
  }
}

export async function pullWhatsAppBridgeQueue(): Promise<
  WhatsAppBridgeQueueItem[]
> {
  const admin = createAdminClient();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const [{ data: queueRow }, { data: hbRow }] = await Promise.all([
    admin
      .from("platform_settings")
      .select("value")
      .eq("key", WHATSAPP_BRIDGE_QUEUE_KEY)
      .maybeSingle(),
    admin
      .from("platform_settings")
      .select("value, updated_at")
      .eq("key", WHATSAPP_BRIDGE_HEARTBEAT_KEY)
      .maybeSingle(),
  ]);

  const hbPrevMs = hbRow?.updated_at ? new Date(hbRow.updated_at).getTime() : 0;
  if (nowMs - hbPrevMs > 15_000) {
    await admin.from("platform_settings").upsert({
      key: WHATSAPP_BRIDGE_HEARTBEAT_KEY,
      value: { lastSeenAt: nowIso, status: "online" },
      updated_at: nowIso,
    });
  }

  return Array.isArray(queueRow?.value)
    ? (queueRow.value as WhatsAppBridgeQueueItem[]).filter(
        (item) => new Date(item.expiresAt).getTime() > nowMs
      )
    : [];
}

export async function ackWhatsAppBridgeQueue(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const idSet = new Set(ids);
  const admin = createAdminClient();
  const nowMs = Date.now();

  const { data: row } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", WHATSAPP_BRIDGE_QUEUE_KEY)
    .maybeSingle();

  const remaining = Array.isArray(row?.value)
    ? (row.value as WhatsAppBridgeQueueItem[]).filter(
        (item) =>
          !idSet.has(item.id) && new Date(item.expiresAt).getTime() > nowMs
      )
    : [];

  await admin.from("platform_settings").upsert({
    key: WHATSAPP_BRIDGE_QUEUE_KEY,
    value: remaining,
    updated_at: new Date(nowMs).toISOString(),
  });
}

export interface VendorQrLinkRequest {
  vendorId: string;
  action: "qr" | "pair";
  phone?: string;
  requestedAt: string;
  expiresAt: string;
}

const WHATSAPP_QR_REQUESTS_KEY = "whatsapp_vendor_qr_requests";

export async function enqueueVendorQrRequest(params: {
  vendorId: string;
  action: "qr" | "pair";
  phone?: string;
}): Promise<void> {
  const admin = createAdminClient();
  const nowMs = Date.now();
  const { data: row } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", WHATSAPP_QR_REQUESTS_KEY)
    .maybeSingle();

  const existing = Array.isArray(row?.value)
    ? (row.value as VendorQrLinkRequest[]).filter(
        (r) =>
          r.vendorId !== params.vendorId &&
          new Date(r.expiresAt).getTime() > nowMs
      )
    : [];

  const nextReq: VendorQrLinkRequest = {
    vendorId: params.vendorId,
    action: params.action,
    phone: params.phone,
    requestedAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + 5 * 60 * 1000).toISOString(),
  };

  await admin.from("platform_settings").upsert(
    {
      key: WHATSAPP_QR_REQUESTS_KEY,
      value: [nextReq, ...existing].slice(0, 50),
      updated_at: new Date(nowMs).toISOString(),
    },
    { onConflict: "key" }
  );
}

export async function pullVendorQrRequests(): Promise<VendorQrLinkRequest[]> {
  const admin = createAdminClient();
  const nowMs = Date.now();
  const { data: row } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", WHATSAPP_QR_REQUESTS_KEY)
    .maybeSingle();

  return Array.isArray(row?.value)
    ? (row.value as VendorQrLinkRequest[]).filter(
        (r) => new Date(r.expiresAt).getTime() > nowMs
      )
    : [];
}

export async function clearVendorQrRequests(vendorIds: string[]): Promise<void> {
  if (vendorIds.length === 0) return;
  const set = new Set(vendorIds);
  const admin = createAdminClient();
  const nowMs = Date.now();
  const { data: row } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", WHATSAPP_QR_REQUESTS_KEY)
    .maybeSingle();

  const remaining = Array.isArray(row?.value)
    ? (row.value as VendorQrLinkRequest[]).filter(
        (r) => !set.has(r.vendorId) && new Date(r.expiresAt).getTime() > nowMs
      )
    : [];

  await admin.from("platform_settings").upsert(
    {
      key: WHATSAPP_QR_REQUESTS_KEY,
      value: remaining,
      updated_at: new Date(nowMs).toISOString(),
    },
    { onConflict: "key" }
  );
}

function maskPhoneForAudit(phoneE164: string): string {
  if (phoneE164.length < 6) return "***";
  return `${phoneE164.slice(0, 4)}****${phoneE164.slice(-4)}`;
}

async function pushToPhoneGateway(params: {
  phoneE164: string;
  messageText: string;
}): Promise<{ ok: boolean; note: string }> {
  const cfg = getPhoneSimGatewayConfig();
  if (!cfg.isConfigured) {
    return {
      ok: false,
      note: "Phone SIM SMS gateway not configured",
    };
  }

  try {
    if (cfg.provider === "traccar") {
      const token = process.env.SMS_GATEWAY_TOKEN?.trim() ?? "";
      const res = await fetch(cfg.url, {
        method: "POST",
        headers: {
          Authorization: token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          to: params.phoneE164,
          message: params.messageText,
        }),
      });
      if (!res.ok) {
        return {
          ok: false,
          note: `Traccar SMS gateway returned HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        note: `SMS sent via ${EXCLUSIVE_SUPER_ADMIN_PHONE}`,
      };
    }

    const username = process.env.SMS_GATEWAY_USERNAME?.trim() ?? "";
    const password = process.env.SMS_GATEWAY_PASSWORD?.trim() ?? "";
    const deviceId = process.env.SMS_GATEWAY_DEVICE_ID?.trim();
    const simNumberRaw = process.env.SMS_GATEWAY_SIM_NUMBER?.trim();
    const simNumber = simNumberRaw ? Number(simNumberRaw) : NaN;
    const basicAuth = Buffer.from(`${username}:${password}`, "utf8").toString(
      "base64"
    );

    const payloadBody: Record<string, unknown> = {
      textMessage: { text: params.messageText },
      phoneNumbers: [params.phoneE164],
      ttl: 300,
      priority: 100,
      withDeliveryReport: true,
    };
    if (deviceId) {
      payloadBody.deviceId = deviceId;
    }
    if (Number.isInteger(simNumber) && simNumber > 0) {
      payloadBody.simNumber = simNumber;
    }

    const res = await fetch(cfg.url, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payloadBody),
      signal: AbortSignal.timeout(7000),
    });

    if (!res.ok) {
      return {
        ok: false,
        note: `SMSGate returned HTTP ${res.status}`,
      };
    }

    return {
      ok: true,
      note: `SMS sent automatically via ${EXCLUSIVE_SUPER_ADMIN_PHONE}`,
    };
  } catch {
    return {
      ok: false,
      note: "Phone SMS gateway unreachable",
    };
  }
}

async function dispatchMsg91OtpWithCode(params: {
  phoneE164: string;
  otp: string;
}): Promise<{ ok: boolean; note: string }> {
  const authkey = process.env.MSG91_AUTH_KEY?.trim();
  const templateId = process.env.MSG91_OTP_TEMPLATE_ID?.trim();
  if (!authkey || !templateId) {
    return { ok: false, note: "MSG91 SMS OTP not configured" };
  }

  try {
    const url = new URL("https://control.msg91.com/api/v5/otp");
    url.searchParams.set("template_id", templateId);
    url.searchParams.set("mobile", toMsg91Mobile(params.phoneE164));
    url.searchParams.set("otp_length", "6");
    url.searchParams.set("otp_expiry", "10");
    url.searchParams.set("otp", params.otp);

    const res = await fetch(url.toString(), {
      method: "POST",
      headers: {
        authkey,
        accept: "application/json",
        "content-type": "application/json",
      },
    });
    const payload = (await res.json().catch(() => ({}))) as {
      type?: string;
      message?: string;
    };
    if (!res.ok || payload.type === "error") {
      return {
        ok: false,
        note: payload.message || `MSG91 SMS returned HTTP ${res.status}`,
      };
    }
    return { ok: true, note: "SMS sent automatically via MSG91" };
  } catch {
    return { ok: false, note: "MSG91 SMS gateway unreachable" };
  }
}

export async function dispatchAutomatedWhatsAppOtp(params: {
  phoneE164: string;
  otp: string;
  messageText: string;
}): Promise<{ ok: boolean; note: string }> {
  const cfg = getWhatsAppOtpGatewayConfig();
  if (!cfg.isConfigured) {
    return { ok: false, note: "WhatsApp gateway not configured" };
  }

  const mobile = toMsg91Mobile(params.phoneE164);

  try {
    if (cfg.provider === "openwa_otp") {
      const baseUrl = (process.env.OPENWA_API_URL?.trim() ?? "").replace(/\/+$/, "");
      const apiKey = process.env.OPENWA_API_KEY?.trim() ?? "";
      const appSlug = process.env.OPENWA_APP_SLUG?.trim() || "localloop";
      const targetUrl = `${baseUrl}/api/v1/apps/${encodeURIComponent(appSlug)}/send-otp`;

      const res = await fetch(targetUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          phone: mobile,
          phoneNumber: mobile,
          otp: params.otp,
          message: params.messageText,
          text: params.messageText,
        }),
        signal: AbortSignal.timeout(7000),
      });

      if (!res.ok) {
        if (process.env.WHATSAPP_BRIDGE_SECRET?.trim()) {
          return enqueueWhatsAppBridgeMessage({
            phoneE164: params.phoneE164,
            messageText: params.messageText,
            kind: "otp",
          });
        }
        return {
          ok: false,
          note: `OpenWA-OTP returned HTTP ${res.status}`,
        };
      }
      return { ok: true, note: "WhatsApp OTP sent via OpenWA-OTP" };
    }

    if (cfg.provider === "webhook") {
      const url = process.env.WHATSAPP_GATEWAY_URL?.trim() ?? "";
      const token = process.env.WHATSAPP_GATEWAY_TOKEN?.trim();
      const session = process.env.WHATSAPP_GATEWAY_SESSION?.trim() || "default";
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
        headers["X-Api-Key"] = token;
      }

      const res = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify({
          phone: mobile,
          phoneE164: params.phoneE164,
          number: mobile,
          chatId: `${mobile}@c.us`,
          session,
          otp: params.otp,
          text: params.messageText,
          message: params.messageText,
        }),
      });
      if (!res.ok) {
        return {
          ok: false,
          note: `WhatsApp gateway returned HTTP ${res.status}`,
        };
      }
      return { ok: true, note: "WhatsApp OTP sent automatically via Gateway" };
    }

    if (cfg.provider === "meta_cloud") {
      const token = process.env.WHATSAPP_CLOUD_ACCESS_TOKEN?.trim() ?? "";
      const phoneNumberId =
        process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID?.trim() ?? "";
      const templateName = process.env.WHATSAPP_OTP_TEMPLATE_NAME?.trim();
      const langCode = process.env.WHATSAPP_OTP_LANG?.trim() || "en_US";
      const graphUrl = `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`;

      const postMeta = async (payloadBody: Record<string, unknown>) =>
        fetch(graphUrl, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payloadBody),
        });

      const buildTemplatePayload = (includeButton: boolean) => ({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: mobile,
        type: "template",
        template: {
          name: templateName,
          language: { code: langCode },
          components: includeButton
            ? [
                {
                  type: "body",
                  parameters: [{ type: "text", text: params.otp }],
                },
                {
                  type: "button",
                  sub_type: "url",
                  index: "0",
                  parameters: [{ type: "text", text: params.otp }],
                },
              ]
            : [
                {
                  type: "body",
                  parameters: [{ type: "text", text: params.otp }],
                },
              ],
        },
      });

      let res: Response;
      if (templateName) {
        // Try standard Meta Authentication template (body + copy-code URL button) first;
        // if the template has no URL button, automatically fall back to body-only params.
        res = await postMeta(buildTemplatePayload(true));
        if (!res.ok) {
          res = await postMeta(buildTemplatePayload(false));
        }
      } else {
        res = await postMeta({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: mobile,
          type: "text",
          text: { body: params.messageText },
        });
      }

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        return {
          ok: false,
          note:
            errJson.error?.message ||
            `Meta WhatsApp Cloud API returned HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        note: "WhatsApp OTP sent automatically via Meta Cloud API",
      };
    }

    if (cfg.provider === "bridge_queue") {
      return enqueueWhatsAppBridgeMessage({
        phoneE164: params.phoneE164,
        messageText: params.messageText,
        kind: "otp",
      });
    }

    const authkey = process.env.MSG91_AUTH_KEY?.trim() ?? "";
    const integratedNumber = process.env.MSG91_WHATSAPP_NUMBER?.trim() ?? "";
    const templateName =
      process.env.MSG91_WHATSAPP_OTP_TEMPLATE_NAME?.trim() ||
      process.env.MSG91_WHATSAPP_TEMPLATE_NAME?.trim() ||
      "";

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
              name: templateName,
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
                    body_1: { type: "text", value: params.otp },
                  },
                },
              ],
            },
          },
        }),
      }
    );

    const waPayload = (await waRes.json().catch(() => ({}))) as {
      type?: string;
      message?: string;
    };
    if (!waRes.ok || waPayload.type === "error") {
      return {
        ok: false,
        note: waPayload.message || `MSG91 WhatsApp returned HTTP ${waRes.status}`,
      };
    }
    return { ok: true, note: "WhatsApp OTP sent automatically via MSG91" };
  } catch {
    return { ok: false, note: "WhatsApp gateway unreachable" };
  }
}

export async function sendPhoneSimTextMessage(params: {
  phoneE164: string;
  messageText: string;
}): Promise<{ ok: boolean; note: string }> {
  return pushToPhoneGateway(params);
}

export async function sendWhatsAppGatewayTextMessage(params: {
  phoneE164: string;
  messageText: string;
  vendorId?: string | null;
  billId?: string | null;
}): Promise<{ ok: boolean; note: string }> {
  const mobile = toMsg91Mobile(params.phoneE164);

  // 0. OpenWA-OTP self-hosted gateway (instant push with queue fallback)
  const openWaUrl = process.env.OPENWA_API_URL?.trim();
  const openWaKey = process.env.OPENWA_API_KEY?.trim();
  if (openWaUrl && openWaKey) {
    const cleanBase = openWaUrl.replace(/\/+$/, "");
    const appSlug = process.env.OPENWA_APP_SLUG?.trim() || "localloop";
    try {
      const res = await fetch(
        `${cleanBase}/api/v1/apps/${encodeURIComponent(appSlug)}/send-message`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": openWaKey,
            Authorization: `Bearer ${openWaKey}`,
          },
          body: JSON.stringify({
            vendorId: params.vendorId ?? undefined,
            billId: params.billId ?? undefined,
            phone: mobile,
            phoneNumber: mobile,
            message: params.messageText,
            text: params.messageText,
          }),
          signal: AbortSignal.timeout(7000),
        }
      );
      if (res.ok) {
        return { ok: true, note: "WhatsApp sent via OpenWA-OTP" };
      }
    } catch {
      // Fallback to webhook or bridge queue if configured
    }
  }

  // 1. Custom Automated WhatsApp Bridge Webhook
  const url = process.env.WHATSAPP_GATEWAY_URL?.trim();
  if (url) {
    const token = process.env.WHATSAPP_GATEWAY_TOKEN?.trim();
    const session = process.env.WHATSAPP_GATEWAY_SESSION?.trim() || "default";
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
      headers["X-Api-Key"] = token;
    }
    try {
      const res = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify({
          phone: mobile,
          phoneE164: params.phoneE164,
          number: mobile,
          chatId: `${mobile}@c.us`,
          session,
          text: params.messageText,
          message: params.messageText,
        }),
      });
      if (!res.ok) {
        return { ok: false, note: `WhatsApp gateway HTTP ${res.status}` };
      }
      return { ok: true, note: "WhatsApp sent automatically via Gateway" };
    } catch {
      return { ok: false, note: "WhatsApp gateway unreachable" };
    }
  }

  // 2. Meta WhatsApp Cloud API fallback for digital receipts / alerts
  const metaToken = process.env.WHATSAPP_CLOUD_ACCESS_TOKEN?.trim();
  const metaPhoneId = process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID?.trim();
  if (metaToken && metaPhoneId) {
    try {
      const receiptTpl = process.env.WHATSAPP_RECEIPT_TEMPLATE_NAME?.trim();
      const langCode = process.env.WHATSAPP_OTP_LANG?.trim() || "en_US";
      const payload = receiptTpl
        ? {
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: mobile,
            type: "template",
            template: {
              name: receiptTpl,
              language: { code: langCode },
              components: [
                {
                  type: "body",
                  parameters: [{ type: "text", text: params.messageText }],
                },
              ],
            },
          }
        : {
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: mobile,
            type: "text",
            text: { body: params.messageText },
          };

      const res = await fetch(
        `https://graph.facebook.com/v21.0/${metaPhoneId}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${metaToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );
      if (!res.ok) {
        return {
          ok: false,
          note: `Meta WhatsApp Cloud API returned HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        note: "WhatsApp sent automatically via Meta Cloud API",
      };
    } catch {
      return { ok: false, note: "Meta WhatsApp Cloud API unreachable" };
    }
  }

  // 3. LocalLoop Background WhatsApp Agent Bridge fallback
  if (process.env.WHATSAPP_BRIDGE_SECRET?.trim()) {
    return enqueueWhatsAppBridgeMessage({
      phoneE164: params.phoneE164,
      messageText: summaryTextOrMessage(params.messageText),
      kind: "receipt",
      vendorId: params.vendorId ?? null,
      billId: params.billId ?? null,
    });
  }

  return { ok: false, note: "WhatsApp gateway not configured" };
}

function summaryTextOrMessage(text: string): string {
  return text;
}

async function appendDispatchAudit(entry: AutomatedOtpDispatchLog): Promise<void> {
  try {
    const admin = createAdminClient();
    const { data: row } = await admin
      .from("platform_settings")
      .select("value")
      .eq("key", DISPATCH_LOG_KEY)
      .maybeSingle();

    const existing = Array.isArray(row?.value)
      ? (row.value as AutomatedOtpDispatchLog[])
      : [];

    await admin.from("platform_settings").upsert({
      key: DISPATCH_LOG_KEY,
      value: [entry, ...existing].slice(0, 200),
      updated_at: new Date().toISOString(),
    });
  } catch {
    // Non-blocking audit log
  }
}

export async function listAutomatedOtpLogs(): Promise<
  AutomatedOtpDispatchLog[]
> {
  const admin = createAdminClient();
  const { data: row } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", DISPATCH_LOG_KEY)
    .maybeSingle();

  return Array.isArray(row?.value)
    ? (row.value as AutomatedOtpDispatchLog[]).slice(0, 200)
    : [];
}

/**
 * Fully automatic dual-channel OTP dispatcher (zero manual admin approval):
 * Generates 1 cryptographically random 6-digit OTP, stores its HMAC-SHA256
 * hash in Supabase, and immediately fires BOTH SMS + WhatsApp in parallel.
 */
export interface AutomatedOtpChannelResult {
  smsSent: boolean;
  whatsappSent: boolean;
  emailSent?: boolean;
  smsNote: string;
  whatsappNote: string;
  emailNote?: string;
}

export async function sendAutomatedPhoneOtp(params: {
  purpose: SimOtpPurpose;
  phoneE164: string;
  email?: string;
}): Promise<{
  ok: boolean;
  channels: AutomatedOtpChannelResult;
  message: string;
}> {
  const otp = String(crypto.randomInt(100000, 1000000));
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const storageKey = buildPhoneSimStorageKey(params.purpose, params.phoneE164);
  const messageText = buildPhoneSimOtpText({ purpose: params.purpose, otp });
  const admin = createAdminClient();

  const { error: storeErr } = await admin.from("platform_settings").upsert({
    key: storageKey,
    value: {
      otpHash: hashPhoneSimOtp(params.purpose, params.phoneE164, otp),
      expiresAt,
      attempts: 0,
    },
    updated_at: nowIso,
  });

  if (storeErr) {
    return {
      ok: false,
      channels: {
        smsSent: false,
        whatsappSent: false,
        emailSent: false,
        smsNote: "Storage failure",
        whatsappNote: "Skipped",
      },
      message: "Could not initialize OTP challenge. Please try again.",
    };
  }

  const smsPromise = (async () => {
    const simCfg = getPhoneSimGatewayConfig();
    if (simCfg.isConfigured) {
      const simRes = await pushToPhoneGateway({
        phoneE164: params.phoneE164,
        messageText,
      });
      if (simRes.ok) return simRes;
    }
    return dispatchMsg91OtpWithCode({ phoneE164: params.phoneE164, otp });
  })();

  const whatsappPromise = dispatchAutomatedWhatsAppOtp({
    phoneE164: params.phoneE164,
    otp,
    messageText,
  });

  const cleanEmail = params.email?.trim().toLowerCase() ?? "";
  const emailPromise =
    cleanEmail && cleanEmail.includes("@") && getEmailGatewayStatus().anyEmailConfigured
      ? sendTransactionalEmail({
          to: cleanEmail,
          subject: `Your LocalLoop Verification Code: ${otp}`,
          text: `${messageText}\n\nCode: ${otp} (valid 10 minutes)`,
          html: `<div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;"><p style="font-size:11px;font-weight:700;text-transform:uppercase;color:#2563eb;margin:0 0 6px;">LocalLoop Verification</p><h2 style="margin:0 0 10px;">Your 6-Digit OTP</h2><p style="font-size:14px;color:#334155;">${escapeHtml(messageText)}</p><div style="margin:18px 0;padding:14px;border-radius:12px;background:#eff6ff;text-align:center;font-size:28px;font-weight:800;letter-spacing:6px;color:#1d4ed8;">${escapeHtml(otp)}</div><p style="font-size:12px;color:#64748b;">Valid for 10 minutes. Do not share this code with anyone.</p></div>`,
        })
      : Promise.resolve({ ok: false, provider: "none" as const, note: "" });

  const [smsRes, waRes, emailRes] = await Promise.all([
    smsPromise,
    whatsappPromise,
    emailPromise,
  ]);
  const channels: AutomatedOtpChannelResult = {
    smsSent: smsRes.ok,
    whatsappSent: waRes.ok,
    emailSent: emailRes.ok,
    smsNote: smsRes.note,
    whatsappNote: waRes.note,
    emailNote: emailRes.note,
  };

  const sentParts: string[] = [];
  if (smsRes.ok) sentParts.push("SMS");
  if (waRes.ok) sentParts.push("WhatsApp");
  if (emailRes.ok) sentParts.push("Email");

  const statusNote =
    sentParts.length > 0
      ? `Auto-sent via ${sentParts.join(" & ")}`
      : `${smsRes.note} · ${waRes.note}`;

  await appendDispatchAudit({
    id: crypto.randomUUID(),
    purpose: params.purpose,
    maskedPhone: maskPhoneForAudit(params.phoneE164),
    smsSent: smsRes.ok,
    whatsappSent: waRes.ok,
    statusNote,
    createdAt: nowIso,
  });

  if (sentParts.length === 0) {
    return {
      ok: false,
      channels,
      message: `Automatic OTP dispatch is not ready yet (${statusNote}). Please check SMSGate/WhatsApp gateway env vars.`,
    };
  }

  return {
    ok: true,
    channels,
    message: `6-digit verification OTP sent automatically via ${sentParts.join(" & ")} (${params.phoneE164}${emailRes.ok ? ` + ${cleanEmail}` : ""}).`,
  };
}

export async function verifyPhoneSimOtp(params: {
  purpose: SimOtpPurpose;
  phoneE164: string;
  otp: string;
}): Promise<{ ok: boolean; message: string }> {
  const storageKey = buildPhoneSimStorageKey(params.purpose, params.phoneE164);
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
    return {
      ok: false,
      message: "No active 6-digit OTP found. Request a new code.",
    };
  }

  if (Date.now() > new Date(record.expiresAt).getTime()) {
    await admin.from("platform_settings").delete().eq("key", storageKey);
    return {
      ok: false,
      message: "6-digit OTP has expired. Request a new code.",
    };
  }

  const attempts = Number(record.attempts ?? 0);
  if (attempts >= 5) {
    await admin.from("platform_settings").delete().eq("key", storageKey);
    return {
      ok: false,
      message: "Too many invalid OTP attempts. Request a new code.",
    };
  }

  const expectedHash = hashPhoneSimOtp(
    params.purpose,
    params.phoneE164,
    params.otp
  );
  const valid =
    record.otpHash.length === expectedHash.length &&
    crypto.timingSafeEqual(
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
    return { ok: false, message: "Invalid 6-digit OTP." };
  }

  await admin.from("platform_settings").delete().eq("key", storageKey);
  return { ok: true, message: "Mobile OTP verified." };
}

function buildEmailOtpStorageKey(purpose: SimOtpPurpose, email: string): string {
  return `sim_email_otp:${purpose}:${email.trim().toLowerCase()}`;
}

export async function sendEmailOnlyOtp(params: {
  purpose: SimOtpPurpose;
  email: string;
}): Promise<{ ok: boolean; message: string }> {
  const cleanEmail = params.email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) {
    return { ok: false, message: "Invalid email address." };
  }
  if (!getEmailGatewayStatus().anyEmailConfigured) {
    return { ok: false, message: "Transactional email provider not configured." };
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const storageKey = buildEmailOtpStorageKey(params.purpose, cleanEmail);
  const admin = createAdminClient();

  const { error: storeErr } = await admin.from("platform_settings").upsert({
    key: storageKey,
    value: {
      otpHash: hashPhoneSimOtp(params.purpose, cleanEmail, otp),
      expiresAt,
      attempts: 0,
    },
    updated_at: nowIso,
  });

  if (storeErr) {
    return { ok: false, message: "Could not store Email OTP challenge." };
  }

  const messageText = buildPhoneSimOtpText({ purpose: params.purpose, otp });
  const emailRes = await sendTransactionalEmail({
    to: cleanEmail,
    subject: `Your LocalLoop Verification Code: ${otp}`,
    text: `${messageText}\n\nCode: ${otp} (valid 10 minutes)`,
    html: `<div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;"><p style="font-size:11px;font-weight:700;text-transform:uppercase;color:#2563eb;margin:0 0 6px;">LocalLoop Verification</p><h2 style="margin:0 0 10px;">Your 6-Digit OTP</h2><p style="font-size:14px;color:#334155;">${escapeHtml(messageText)}</p><div style="margin:18px 0;padding:14px;border-radius:12px;background:#eff6ff;text-align:center;font-size:28px;font-weight:800;letter-spacing:6px;color:#1d4ed8;">${escapeHtml(otp)}</div><p style="font-size:12px;color:#64748b;">Valid for 10 minutes. Do not share this code with anyone.</p></div>`,
  });

  if (!emailRes.ok) {
    return { ok: false, message: emailRes.note };
  }

  return {
    ok: true,
    message: `6-digit Email OTP sent to ${cleanEmail}.`,
  };
}

export async function verifyEmailOnlyOtp(params: {
  purpose: SimOtpPurpose;
  email: string;
  otp: string;
}): Promise<{ ok: boolean; message: string }> {
  const cleanEmail = params.email.trim().toLowerCase();
  const storageKey = buildEmailOtpStorageKey(params.purpose, cleanEmail);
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
    return { ok: false, message: "No active Email OTP found." };
  }

  if (Date.now() > new Date(record.expiresAt).getTime()) {
    await admin.from("platform_settings").delete().eq("key", storageKey);
    return { ok: false, message: "Email OTP has expired. Request a new code." };
  }

  const attempts = Number(record.attempts ?? 0);
  if (attempts >= 5) {
    await admin.from("platform_settings").delete().eq("key", storageKey);
    return { ok: false, message: "Too many invalid OTP attempts." };
  }

  const expectedHash = hashPhoneSimOtp(params.purpose, cleanEmail, params.otp);
  const valid =
    record.otpHash.length === expectedHash.length &&
    crypto.timingSafeEqual(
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
