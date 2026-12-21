import crypto from "node:crypto";
import { EXCLUSIVE_SUPER_ADMIN_PHONE } from "@/lib/auth/super-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  buildPhoneSimOtpText,
  buildPhoneSimStorageKey,
  getPhoneSimGatewayConfig,
  hashPhoneSimOtp,
  type PhoneSimGatewayConfig,
  type SimOtpPurpose,
} from "./phone-sim-otp-helpers";

export {
  buildPhoneSimOtpText,
  buildPhoneSimStorageKey,
  getPhoneSimGatewayConfig,
  hashPhoneSimOtp,
  type PhoneSimGatewayConfig,
  type SimOtpPurpose,
};

export interface SimOtpOutboxItem {
  id: string;
  purpose: SimOtpPurpose;
  phoneE164: string;
  otp: string;
  messageText: string;
  status: "queued" | "auto_sent" | "manual_sent";
  gatewayNote: string;
  createdAt: string;
  expiresAt: string;
}

const OUTBOX_KEY = "admin_sim_otp_outbox";

async function pushToPhoneGateway(params: {
  phoneE164: string;
  messageText: string;
}): Promise<{ ok: boolean; note: string }> {
  const cfg = getPhoneSimGatewayConfig();
  if (!cfg.isConfigured) {
    return {
      ok: false,
      note: "Queued in Super Admin SIM (8919655002) Outbox",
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
          note: `Traccar phone gateway returned HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        note: `Auto-sent via Phone SIM (${EXCLUSIVE_SUPER_ADMIN_PHONE})`,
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
    });

    if (!res.ok) {
      return {
        ok: false,
        note: `Android SMS Gateway returned HTTP ${res.status}`,
      };
    }

    return {
      ok: true,
      note: `Auto-sent via Phone SIM (${EXCLUSIVE_SUPER_ADMIN_PHONE})`,
    };
  } catch {
    return {
      ok: false,
      note: "Phone SMS gateway unreachable; queued in Super Admin Outbox",
    };
  }
}

export async function sendPhoneSimTextMessage(params: {
  phoneE164: string;
  messageText: string;
}): Promise<{ ok: boolean; note: string }> {
  return pushToPhoneGateway(params);
}

async function appendOutboxEntry(entry: SimOtpOutboxItem): Promise<void> {
  const admin = createAdminClient();
  const { data: row } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", OUTBOX_KEY)
    .maybeSingle();

  const existing = Array.isArray(row?.value)
    ? (row.value as SimOtpOutboxItem[])
    : [];
  const nowMs = Date.now();
  const fresh = existing
    .filter((item) => new Date(item.expiresAt).getTime() > nowMs)
    .slice(0, 19);

  await admin.from("platform_settings").upsert({
    key: OUTBOX_KEY,
    value: [entry, ...fresh],
    updated_at: new Date().toISOString(),
  });
}

export async function listSimOtpOutbox(): Promise<SimOtpOutboxItem[]> {
  const admin = createAdminClient();
  const { data: row } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", OUTBOX_KEY)
    .maybeSingle();

  const list = Array.isArray(row?.value)
    ? (row.value as SimOtpOutboxItem[])
    : [];
  const nowMs = Date.now();
  return list.filter((item) => new Date(item.expiresAt).getTime() > nowMs);
}

export async function updateSimOtpOutboxItem(params: {
  id: string;
  action: "mark_sent" | "delete";
}): Promise<SimOtpOutboxItem[]> {
  const admin = createAdminClient();
  const current = await listSimOtpOutbox();
  const next =
    params.action === "delete"
      ? current.filter((i) => i.id !== params.id)
      : current.map((i) =>
          i.id === params.id ? { ...i, status: "manual_sent" as const } : i
        );

  await admin.from("platform_settings").upsert({
    key: OUTBOX_KEY,
    value: next,
    updated_at: new Date().toISOString(),
  });
  return next;
}

/**
 * Generates a real 6-digit OTP challenge, hashes it into Supabase,
 * dispatches via owner's Phone SIM gateway (+918919655002) if connected,
 * and records an outbox entry on /admin for 1-tap phone dispatch.
 */
export async function sendPhoneSimOtp(params: {
  purpose: SimOtpPurpose;
  phoneE164: string;
}): Promise<{
  ok: boolean;
  mode: "phone_sim_auto" | "phone_sim_outbox";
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
      mode: "phone_sim_outbox",
      message: "Could not store OTP challenge.",
    };
  }

  const pushRes = await pushToPhoneGateway({
    phoneE164: params.phoneE164,
    messageText,
  });

  await appendOutboxEntry({
    id: crypto.randomUUID(),
    purpose: params.purpose,
    phoneE164: params.phoneE164,
    otp,
    messageText,
    status: pushRes.ok ? "auto_sent" : "queued",
    gatewayNote: pushRes.note,
    createdAt: nowIso,
    expiresAt,
  });

  if (pushRes.ok) {
    return {
      ok: true,
      mode: "phone_sim_auto",
      message: `6-digit SMS OTP sent automatically via owner mobile ${EXCLUSIVE_SUPER_ADMIN_PHONE} to ${params.phoneE164}.`,
    };
  }

  return {
    ok: true,
    mode: "phone_sim_outbox",
    message: `6-digit OTP generated for ${params.phoneE164}. Check your Super Admin SIM Outbox (/admin) to tap & send from ${EXCLUSIVE_SUPER_ADMIN_PHONE} (or connect sms-gate.app for automatic SMS).`,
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
      message: "No active 6-digit SMS OTP found. Request a new code.",
    };
  }

  if (Date.now() > new Date(record.expiresAt).getTime()) {
    await admin.from("platform_settings").delete().eq("key", storageKey);
    return {
      ok: false,
      message: "6-digit SMS OTP has expired. Request a new code.",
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
    return { ok: false, message: "Invalid 6-digit SMS OTP." };
  }

  await admin.from("platform_settings").delete().eq("key", storageKey);

  // Clean completed OTP from outbox asynchronously
  try {
    const outbox = await listSimOtpOutbox();
    const cleaned = outbox.filter(
      (i) => !(i.phoneE164 === params.phoneE164 && i.purpose === params.purpose)
    );
    await admin.from("platform_settings").upsert({
      key: OUTBOX_KEY,
      value: cleaned,
      updated_at: new Date().toISOString(),
    });
  } catch {
    // Non-blocking cleanup
  }

  return { ok: true, message: "Mobile OTP verified." };
}
