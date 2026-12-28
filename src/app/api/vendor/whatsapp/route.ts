import { NextResponse } from "next/server";
import { isWhatsAppBridgeOnline } from "@/lib/ai/supervisor";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { enqueueVendorQrRequest } from "@/lib/messaging/phone-sim-otp";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  loadVendorWhatsAppConfig,
  loadVendorWhatsAppLogs,
} from "@/lib/whatsapp/dispatch-invoice";
import {
  maskSecretToken,
  updateVendorWhatsAppSchema,
  vendorWaConfigSettingKey,
  type VendorWhatsAppConfig,
} from "@/lib/whatsapp/multi-tenant";

function resolveBridgeServerConfig() {
  const url = process.env.OPENWA_API_URL?.trim().replace(/\/+$/, "") || "";
  const secret = (
    process.env.OPENWA_API_KEY ||
    process.env.WHATSAPP_BRIDGE_SECRET ||
    ""
  ).trim();
  return { url, secret, configured: Boolean(url && secret) };
}

export async function GET(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "business_owner")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const business = ctx.ownedBusinesses[0];
  if (!business) {
    return NextResponse.json({ error: "Business not found." }, { status: 404 });
  }

  const wantsQr = new URL(request.url).searchParams.get("qr") === "1";
  const bridge = resolveBridgeServerConfig();
  const admin = createAdminClient();

  const [config, logs, sessionRes, hbRes] = await Promise.all([
    loadVendorWhatsAppConfig(business.id),
    loadVendorWhatsAppLogs(business.id),
    admin
      .from("platform_settings")
      .select("value")
      .eq("key", `whatsapp_vendor_session:${business.id}`)
      .maybeSingle(),
    admin
      .from("platform_settings")
      .select("value, updated_at")
      .eq("key", "whatsapp_bridge_heartbeat")
      .maybeSingle(),
  ]);

  const hbLastSeen =
    (hbRes.data?.value as { lastSeenAt?: string } | undefined)?.lastSeenAt ??
    hbRes.data?.updated_at ??
    null;
  const bridgeOnline = isWhatsAppBridgeOnline(hbLastSeen);

  let qrDataUrl: string | null = null;
  let pairingCode: string | null = null;
  let liveConnected: boolean | null = null;
  let liveUser: string | null = null;
  let bridgeReachable = bridgeOnline;

  // 1. Direct server push if OPENWA_API_URL is set on Vercel
  if (wantsQr && bridge.configured) {
    try {
      const res = await fetch(
        `${bridge.url}/api/v1/vendors/${encodeURIComponent(business.id)}/status?init=1&secret=${encodeURIComponent(bridge.secret)}`,
        {
          headers: {
            "x-api-key": bridge.secret,
            Authorization: `Bearer ${bridge.secret}`,
          },
          signal: AbortSignal.timeout(6500),
        }
      );
      if (res.ok) {
        const st = (await res.json()) as {
          connected?: boolean;
          user?: string | null;
          qrDataUrl?: string | null;
          pairingCode?: string | null;
        };
        bridgeReachable = true;
        liveConnected = Boolean(st.connected);
        liveUser = st.user ?? null;
        qrDataUrl = st.qrDataUrl ?? null;
        pairingCode = st.pairingCode ?? null;
      }
    } catch {
      // Fallback gracefully to Supabase QR relay
    }
  }

  const liveSession = (sessionRes.data?.value ?? null) as {
    connected?: boolean;
    connectedJid?: string | null;
    qrDataUrl?: string | null;
    pairingCode?: string | null;
    updatedAt?: string;
  } | null;

  // 2. Zero-tunnel Supabase Relay fallback (avoid clobbering active 8-digit pairing flow)
  if (wantsQr && !qrDataUrl && !liveSession?.qrDataUrl && !liveSession?.pairingCode && liveConnected !== true) {
    await enqueueVendorQrRequest({ vendorId: business.id, action: "qr" });
  }

  if (!qrDataUrl && liveSession?.qrDataUrl) {
    qrDataUrl = liveSession.qrDataUrl;
  }
  if (!pairingCode && liveSession?.pairingCode) {
    pairingCode = liveSession.pairingCode;
  }

  const isConnected =
    liveConnected !== null
      ? liveConnected
      : Boolean(liveSession?.connected);

  if (isConnected && (config.mode !== "vendor_linked" || config.connectionStatus !== "connected")) {
    const updated: VendorWhatsAppConfig = {
      ...config,
      mode: "vendor_linked",
      autoSendReceipts: true,
      connectionStatus: "connected",
      connectedJid: liveUser ?? liveSession?.connectedJid ?? config.connectedJid,
      updatedAt: new Date().toISOString(),
    };
    await admin.from("platform_settings").upsert(
      {
        key: vendorWaConfigSettingKey(business.id),
        value: updated,
        description: `Isolated WhatsApp config for ${business.name}`,
        updated_by: ctx.userId,
      },
      { onConflict: "key" }
    );
  }

  return NextResponse.json({
    businessId: business.id,
    businessName: business.name,
    openWaUrlConfigured: bridge.configured,
    bridgeReachable,
    bridgeLastSeenAt: hbLastSeen,
    qrDataUrl: isConnected ? null : qrDataUrl,
    pairingCode: isConnected ? null : pairingCode,
    config: {
      ...config,
      cloudAccessTokenMasked: maskSecretToken(config.cloudAccessToken),
      cloudAccessToken: "",
      hasCloudAccessToken: Boolean(config.cloudAccessToken),
      connectionStatus: isConnected ? "connected" : "disconnected",
      connectedJid: liveUser ?? liveSession?.connectedJid ?? config.connectedJid,
    },
    logs: logs.slice(0, 25),
  });
}

export async function PATCH(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "business_owner")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const business = ctx.ownedBusinesses[0];
  if (!business) {
    return NextResponse.json({ error: "Business not found." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = updateVendorWhatsAppSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid WhatsApp settings." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const existing = await loadVendorWhatsAppConfig(business.id);
  const nextConfig: VendorWhatsAppConfig = {
    ...existing,
    mode: d.mode,
    vendorPhoneE164: d.vendorPhoneE164,
    cloudPhoneNumberId: d.cloudPhoneNumberId,
    cloudAccessToken: d.cloudAccessToken.trim() || existing.cloudAccessToken,
    cloudTemplateName: d.cloudTemplateName,
    cloudTemplateLang: d.cloudTemplateLang || "en_US",
    autoSendReceipts: d.autoSendReceipts,
    requireCustomerConsent: d.requireCustomerConsent,
    updatedAt: new Date().toISOString(),
  };

  const admin = createAdminClient();
  const { error } = await admin.from("platform_settings").upsert(
    {
      key: vendorWaConfigSettingKey(business.id),
      value: nextConfig,
      description: `Isolated WhatsApp config for ${business.name}`,
      updated_by: ctx.userId,
    },
    { onConflict: "key" }
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    config: {
      ...nextConfig,
      cloudAccessToken: "",
      cloudAccessTokenMasked: maskSecretToken(nextConfig.cloudAccessToken),
      hasCloudAccessToken: Boolean(nextConfig.cloudAccessToken),
    },
  });
}

/** Triggers QR or 8-digit pairing code over HTTPS OR Supabase QR Relay (works on Mobile & Laptop) */
export async function POST(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "business_owner")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const business = ctx.ownedBusinesses[0];
  if (!business) {
    return NextResponse.json({ error: "Business not found." }, { status: 404 });
  }

  let body: {
    phone?: string;
    action?: "pair" | "enable_qr" | "mark_connected";
    connectedJid?: string;
  };
  try {
    body = (await request.json()) as {
      phone?: string;
      action?: "pair" | "enable_qr" | "mark_connected";
      connectedJid?: string;
    };
  } catch {
    body = {};
  }

  const admin = createAdminClient();
  const existing = await loadVendorWhatsAppConfig(business.id);

  if (body.action === "enable_qr" || body.action === "mark_connected") {
    const updated: VendorWhatsAppConfig = {
      ...existing,
      mode: "vendor_linked",
      autoSendReceipts: true,
      connectionStatus:
        body.action === "mark_connected" ? "connected" : existing.connectionStatus,
      connectedJid: body.connectedJid ?? existing.connectedJid,
      updatedAt: new Date().toISOString(),
    };
    await admin.from("platform_settings").upsert(
      {
        key: vendorWaConfigSettingKey(business.id),
        value: updated,
        updated_by: ctx.userId,
      },
      { onConflict: "key" }
    );
    if (body.action === "enable_qr") {
      await enqueueVendorQrRequest({ vendorId: business.id, action: "qr" });
    }
    return NextResponse.json({ ok: true, mode: "vendor_linked" });
  }

  const bridge = resolveBridgeServerConfig();
  if (bridge.configured) {
    try {
      const res = await fetch(
        `${bridge.url}/api/v1/vendors/${encodeURIComponent(business.id)}/pair`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": bridge.secret,
            Authorization: `Bearer ${bridge.secret}`,
          },
          body: JSON.stringify({ phone: body.phone || business.phone_e164 }),
          signal: AbortSignal.timeout(8000),
        }
      );
      const json = await res.json();
      if (res.ok) {
        return NextResponse.json({ ok: true, code: json.code, vendorId: business.id });
      }
    } catch {
      // Fallback gracefully to Supabase relay
    }
  }

  // Enqueue 8-digit pairing request via Supabase relay (picks up within 1s)
  await enqueueVendorQrRequest({
    vendorId: business.id,
    action: "pair",
    phone: body.phone || business.phone_e164,
  });

  return NextResponse.json({
    ok: true,
    queued: true,
    vendorId: business.id,
  });
}
