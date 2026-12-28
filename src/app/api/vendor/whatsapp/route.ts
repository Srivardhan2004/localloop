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

export async function GET() {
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

  const [config, logs, sessionRes] = await Promise.all([
    loadVendorWhatsAppConfig(business.id),
    loadVendorWhatsAppLogs(business.id),
    createAdminClient()
      .from("platform_settings")
      .select("value")
      .eq("key", `whatsapp_vendor_session:${business.id}`)
      .maybeSingle(),
  ]);

  const liveSession = (sessionRes.data?.value ?? null) as {
    connected?: boolean;
    connectedJid?: string | null;
    updatedAt?: string;
  } | null;

  return NextResponse.json({
    businessId: business.id,
    businessName: business.name,
    openWaUrlConfigured: Boolean(
      process.env.OPENWA_API_URL?.trim() && process.env.OPENWA_API_KEY?.trim()
    ),
    config: {
      ...config,
      cloudAccessTokenMasked: maskSecretToken(config.cloudAccessToken),
      cloudAccessToken: "",
      hasCloudAccessToken: Boolean(config.cloudAccessToken),
      connectionStatus: liveSession?.connected
        ? "connected"
        : config.connectionStatus,
      connectedJid: liveSession?.connectedJid ?? config.connectedJid,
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
    // Keep existing secret token when owner leaves password field blank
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

/** Requests an isolated 8-digit WhatsApp pairing code for this vendor if OPENWA_API_URL is live */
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

  let body: { phone?: string };
  try {
    body = (await request.json()) as { phone?: string };
  } catch {
    body = {};
  }

  const openWaUrl = process.env.OPENWA_API_URL?.trim();
  const openWaKey = (
    process.env.OPENWA_API_KEY ||
    process.env.WHATSAPP_BRIDGE_SECRET ||
    ""
  ).trim();

  if (!openWaUrl || !openWaKey) {
    return NextResponse.json(
      {
        error:
          "Cloud bridge URL (OPENWA_API_URL) not set on Vercel yet. Open your bridge at /qr?vendorId=" +
          business.id +
          "&secret=YOUR_BRIDGE_SECRET to link this shop's WhatsApp.",
      },
      { status: 503 }
    );
  }

  try {
    const res = await fetch(
      `${openWaUrl.replace(/\/+$/, "")}/api/v1/vendors/${encodeURIComponent(business.id)}/pair`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": openWaKey,
          Authorization: `Bearer ${openWaKey}`,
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
