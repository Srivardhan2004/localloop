import crypto from "node:crypto";
import { sendWhatsAppGatewayTextMessage } from "@/lib/messaging/phone-sim-otp";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  defaultVendorWhatsAppConfig,
  isDuplicateBillDispatch,
  vendorWaConfigSettingKey,
  vendorWaLogsSettingKey,
  type VendorWhatsAppConfig,
  type VendorWhatsAppMode,
  type WhatsAppDeliveryLog,
  type WhatsAppDeliveryStatus,
} from "./multi-tenant";

export async function loadVendorWhatsAppConfig(
  businessId: string
): Promise<VendorWhatsAppConfig> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", vendorWaConfigSettingKey(businessId))
    .maybeSingle();

  const defaults = defaultVendorWhatsAppConfig(businessId);
  if (!data?.value || typeof data.value !== "object") {
    return defaults;
  }
  return {
    ...defaults,
    ...(data.value as Partial<VendorWhatsAppConfig>),
    businessId,
  };
}

export async function loadVendorWhatsAppLogs(
  businessId: string
): Promise<WhatsAppDeliveryLog[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", vendorWaLogsSettingKey(businessId))
    .maybeSingle();

  return Array.isArray(data?.value) ? (data.value as WhatsAppDeliveryLog[]) : [];
}

async function appendVendorWhatsAppLog(
  entry: WhatsAppDeliveryLog
): Promise<void> {
  const admin = createAdminClient();
  const existing = await loadVendorWhatsAppLogs(entry.businessId);
  await admin.from("platform_settings").upsert(
    {
      key: vendorWaLogsSettingKey(entry.businessId),
      value: [entry, ...existing].slice(0, 100),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" }
  );
}

async function sendViaVendorCloudApi(params: {
  config: VendorWhatsAppConfig;
  phoneE164: string;
  customerName: string;
  messageText: string;
  invoiceUrl: string;
}): Promise<{ ok: boolean; note: string }> {
  const phoneId = params.config.cloudPhoneNumberId.trim();
  const token = params.config.cloudAccessToken.trim();
  if (!phoneId || !token) {
    return {
      ok: false,
      note: "Vendor Meta Cloud Phone Number ID or Access Token missing",
    };
  }

  const mobile = params.phoneE164.replace(/\D/g, "");
  const tplName = params.config.cloudTemplateName.trim();
  const langCode = params.config.cloudTemplateLang.trim() || "en_US";

  const bodyPayload = tplName
    ? {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: mobile,
        type: "template",
        template: {
          name: tplName,
          language: { code: langCode },
          components: [
            {
              type: "body",
              parameters: [
                { type: "text", text: params.customerName || "Customer" },
                { type: "text", text: params.messageText },
              ],
            },
          ],
        },
      }
    : {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: mobile,
        type: "text",
        text: { body: `${params.messageText}\nView Invoice: ${params.invoiceUrl}` },
      };

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(bodyPayload),
        signal: AbortSignal.timeout(6500),
      }
    );

    if (!res.ok) {
      const errJson = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      return {
        ok: false,
        note:
          errJson.error?.message ||
          `Vendor Meta Cloud API returned HTTP ${res.status}`,
      };
    }

    return {
      ok: true,
      note: "Sent via Vendor's Official Meta WhatsApp Cloud API",
    };
  } catch {
    return { ok: false, note: "Vendor Meta Cloud API unreachable" };
  }
}

export interface VendorInvoiceDispatchResult {
  handled: boolean;
  sent: boolean;
  deduplicated?: boolean;
  status: WhatsAppDeliveryStatus;
  modeUsed: VendorWhatsAppMode;
  note: string;
}

export async function dispatchVendorWhatsAppInvoice(params: {
  vendorId: string;
  billId: string;
  customerName: string;
  customerPhoneE164: string;
  invoiceUrl: string;
  messageText: string;
  consentGranted?: boolean;
  forceResend?: boolean;
  allowPlatformFallback?: boolean;
}): Promise<VendorInvoiceDispatchResult> {
  const [config, logs] = await Promise.all([
    loadVendorWhatsAppConfig(params.vendorId),
    loadVendorWhatsAppLogs(params.vendorId),
  ]);

  if (!config.autoSendReceipts && !params.forceResend) {
    return {
      handled: true,
      sent: false,
      status: "failed",
      modeUsed: config.mode,
      note: "Vendor auto-send WhatsApp receipts disabled in Settings",
    };
  }

  if (config.requireCustomerConsent && params.consentGranted === false) {
    await appendVendorWhatsAppLog({
      id: crypto.randomUUID(),
      businessId: params.vendorId,
      billId: params.billId,
      customerName: params.customerName,
      customerPhoneE164: params.customerPhoneE164,
      modeUsed: config.mode,
      status: "skipped_no_consent",
      providerNote: "Skipped: customer WhatsApp consent not granted",
      createdAt: new Date().toISOString(),
    });
    return {
      handled: true,
      sent: false,
      status: "skipped_no_consent",
      modeUsed: config.mode,
      note: "Skipped: customer WhatsApp consent not granted",
    };
  }

  if (
    !params.forceResend &&
    isDuplicateBillDispatch(logs, params.vendorId, params.billId)
  ) {
    return {
      handled: true,
      sent: true,
      deduplicated: true,
      status: "sent",
      modeUsed: config.mode,
      note: `Duplicate skipped for ${params.billId} (already dispatched)`,
    };
  }

  if (config.mode === "platform_bridge" && !params.allowPlatformFallback) {
    return {
      handled: false,
      sent: false,
      status: "queued",
      modeUsed: "platform_bridge",
      note: "",
    };
  }

  let ok = false;
  let note = "";
  let status: WhatsAppDeliveryStatus = "failed";

  if (config.mode === "vendor_cloud_api") {
    const cloudRes = await sendViaVendorCloudApi({
      config,
      phoneE164: params.customerPhoneE164,
      customerName: params.customerName,
      messageText: params.messageText,
      invoiceUrl: params.invoiceUrl,
    });
    ok = cloudRes.ok;
    note = cloudRes.note;
    status = cloudRes.ok ? "sent" : "failed";
  } else {
    const gwRes = await sendWhatsAppGatewayTextMessage({
      phoneE164: params.customerPhoneE164,
      messageText: params.messageText,
      vendorId:
        config.mode === "vendor_linked" ? params.vendorId : null,
      billId: params.billId,
    });
    ok = gwRes.ok;
    note = gwRes.note;
    status = gwRes.ok
      ? gwRes.note.toLowerCase().includes("bridge")
        ? "queued"
        : "sent"
      : "failed";
  }

  await appendVendorWhatsAppLog({
    id: crypto.randomUUID(),
    businessId: params.vendorId,
    billId: params.billId,
    customerName: params.customerName,
    customerPhoneE164: params.customerPhoneE164,
    modeUsed: config.mode,
    status,
    providerNote: note,
    createdAt: new Date().toISOString(),
  });

  return {
    handled: true,
    sent: ok,
    status,
    modeUsed: config.mode,
    note,
  };
}
