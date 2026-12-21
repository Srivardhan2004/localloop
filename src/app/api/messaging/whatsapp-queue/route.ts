import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ackWhatsAppBridgeQueue,
  pullWhatsAppBridgeQueue,
} from "@/lib/messaging/phone-sim-otp";

const ackSchema = z.object({
  ackIds: z.array(z.string().min(1)).min(1),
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
      { error: "Provide ackIds array to acknowledge dispatched messages." },
      { status: 400 }
    );
  }

  await ackWhatsAppBridgeQueue(parsed.data.ackIds);
  return NextResponse.json({ ok: true, cleared: parsed.data.ackIds.length });
}
