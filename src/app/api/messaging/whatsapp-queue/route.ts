import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  ackWhatsAppBridgeQueue,
  pullWhatsAppBridgeQueue,
} from "@/lib/messaging/phone-sim-otp";

const ackSchema = z.object({
  ackIds: z.array(z.string().min(1)).default([]),
  vendorSession: z
    .object({
      vendorId: z.string().min(1).max(120),
      connected: z.boolean(),
      connectedJid: z.string().nullable().optional(),
    })
    .optional(),
});

function isAuthorizedBridgeRequest(request: Request): boolean {
  const configuredSecret = process.env.WHATSAPP_BRIDGE_SECRET?.trim();
  if (!configuredSecret) return false;

  const authHeader = request.headers.get("authorization") ?? "";
  const apiKeyHeader = request.headers.get("x-bridge-secret") ?? "";
  const bearerToken = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const candidate = bearerToken || apiKeyHeader.trim();
  if (!candidate || candidate.length !== configuredSecret.length) {
    return false;
  }

  return crypto.timingSafeEqual(
    Buffer.from(candidate, "utf8"),
    Buffer.from(configuredSecret, "utf8")
  );
}

export async function GET(request: Request) {
  if (!process.env.WHATSAPP_BRIDGE_SECRET?.trim()) {
    return NextResponse.json(
      { error: "WHATSAPP_BRIDGE_SECRET is not configured on this server." },
      { status: 503 }
    );
  }
  if (!isAuthorizedBridgeRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const items = await pullWhatsAppBridgeQueue();
  return NextResponse.json({ ok: true, items });
}

export async function POST(request: Request) {
  if (!process.env.WHATSAPP_BRIDGE_SECRET?.trim()) {
    return NextResponse.json(
      { error: "WHATSAPP_BRIDGE_SECRET is not configured on this server." },
      { status: 503 }
    );
  }
  if (!isAuthorizedBridgeRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = ackSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Provide ackIds array or vendorSession update." },
      { status: 400 }
    );
  }

  if (parsed.data.ackIds.length > 0) {
    await ackWhatsAppBridgeQueue(parsed.data.ackIds);
  }

  if (parsed.data.vendorSession) {
    const admin = createAdminClient();
    const cleanVendorId = parsed.data.vendorSession.vendorId.trim();
    if (cleanVendorId && cleanVendorId !== "default") {
      await admin.from("platform_settings").upsert(
        {
          key: `whatsapp_vendor_session:${cleanVendorId}`,
          value: {
            vendorId: cleanVendorId,
            connected: parsed.data.vendorSession.connected,
            connectedJid: parsed.data.vendorSession.connectedJid ?? null,
            updatedAt: new Date().toISOString(),
          },
          updated_at: new Date().toISOString(),
        },
        { onConflict: "key" }
      );
    }
  }

  return NextResponse.json({
    ok: true,
    cleared: parsed.data.ackIds.length,
    vendorSynced: Boolean(parsed.data.vendorSession),
  });
}
