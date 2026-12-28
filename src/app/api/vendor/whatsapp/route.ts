import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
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

  const [config, logs, sessionRes] = await Promise.all([
    loadVendorWhatsAppConfig(business.id),
    loadVendorWhatsAppLogs(business.id),
    admin
      .from("platform_settings")
      .select("value")
      .eq("key", `whatsapp_vendor_session:${business.id}`)
      .maybeSingle(),
  ]);

  let qrDataUrl: string | null = null;
  let pairingCode: string | null = null;
  let liveConnected: boolean | null = null;
  let liveUser: string | null = null;
  let bridgeReachable = false;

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

        // Auto-activate vendor_linked once connected via QR scan
        if (liveConnected && config.mode !== "vendor_linked") {
          const updated: VendorWhatsAppConfig = {
            ...config,
            mode: "vendor_linked",
            autoSendReceipts: true,
            connectionStatus: "connected",
            connectedJid: liveUser,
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
      }
    } catch {
      bridgeReachable = false;
    }
  }

  const liveSession = (sessionRes.data?.value ?? null) as {
    connected?: boolean;
    connectedJid?: string | null;
    updatedAt?: string;
  } | null;

  const isConnected =
    liveConnected !== null
      ? liveConnected
      : Boolean(liveSession?.connected || config.connectionStatus === "connected");

  return NextResponse.json({
    businessId: business.id,
    businessName: business.name,
    openWaUrlConfigured: bridge.configured,
    bridgeReachable,
    qrDataUrl,
    pairingCode,
    config: {
      ...config,
      cloudAccessTokenMasked: maskSecretToken(config.cloudAccessToken),
      cloudAccessToken: "",
      hasCloudAccessToken: Boolean(config.cloudAccessToken),
      connectionStatus: isConnected ? "connected" : config.connectionStatus,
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

/** Requests 8-digit pairing code or auto-enables vendor_linked QR mode */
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
    return NextResponse.json({ ok: true, mode: "vendor_linked" });
  }

  const bridge = resolveBridgeServerConfig();
  if (!bridge.configured) {
    return NextResponse.json(
      { needLocalBridge: true, vendorId: business.id },
      { status: 503 }
    );
  }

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
    if (!res.ok) {
      return NextResponse.json(
        { error: json.error || "Failed to generate pairing code." },
        { status: res.status }
      );
    }
    return NextResponse.json({ ok: true, code: json.code, vendorId: business.id });
  } catch {
    return NextResponse.json(
      { error: "Messaging bridge is unreachable right now." },
      { status: 503 }
    );
  }
}
