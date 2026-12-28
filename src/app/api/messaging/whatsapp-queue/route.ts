import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  ackWhatsAppBridgeQueue,
  clearVendorQrRequests,
  pullVendorQrRequests,
  pullWhatsAppBridgeQueue,
} from "@/lib/messaging/phone-sim-otp";

const vendorSnapshotSchema = z.object({
  vendorId: z.string().min(1).max(120),
  connected: z.boolean(),
  connectedJid: z.string().nullable().optional(),
  qrDataUrl: z.string().nullable().optional(),
  pairingCode: z.string().nullable().optional(),
});

const ackSchema = z.object({
  ackIds: z.array(z.string().min(1)).default([]),
  vendorSession: vendorSnapshotSchema.optional(),
  vendorSnapshots: z.array(vendorSnapshotSchema).max(50).optional(),
  clearQrVendorIds: z.array(z.string().min(1)).max(50).optional(),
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

  const [items, qrRequests] = await Promise.all([
    pullWhatsAppBridgeQueue(),
    pullVendorQrRequests(),
  ]);
  return NextResponse.json({ ok: true, items, qrRequests });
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
      { error: "Provide ackIds array or vendorSnapshots update." },
      { status: 400 }
    );
  }

  if (parsed.data.ackIds.length > 0) {
    await ackWhatsAppBridgeQueue(parsed.data.ackIds);
  }

  const snapshots = [
    ...(parsed.data.vendorSession ? [parsed.data.vendorSession] : []),
    ...(parsed.data.vendorSnapshots ?? []),
  ];

  if (snapshots.length > 0) {
    const admin = createAdminClient();
    const nowIso = new Date().toISOString();
    await Promise.all(
      snapshots
        .filter((s) => s.vendorId.trim() && s.vendorId.trim() !== "default")
        .map((s) =>
          admin.from("platform_settings").upsert(
            {
              key: `whatsapp_vendor_session:${s.vendorId.trim()}`,
              value: {
                vendorId: s.vendorId.trim(),
                connected: s.connected,
                connectedJid: s.connectedJid ?? null,
                qrDataUrl: s.connected ? null : s.qrDataUrl ?? null,
                pairingCode: s.connected ? null : s.pairingCode ?? null,
                updatedAt: nowIso,
              },
              updated_at: nowIso,
            },
            { onConflict: "key" }
          )
        )
    );
  }

  if (parsed.data.clearQrVendorIds && parsed.data.clearQrVendorIds.length > 0) {
    await clearVendorQrRequests(parsed.data.clearQrVendorIds);
  }

  return NextResponse.json({
    ok: true,
    cleared: parsed.data.ackIds.length,
    syncedVendors: snapshots.length,
  });
}
