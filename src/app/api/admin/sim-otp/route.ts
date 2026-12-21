import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { isAuthorizedSuperAdminIdentity } from "@/lib/auth/super-admin";
import {
  getPhoneSimGatewayConfig,
  listSimOtpOutbox,
  updateSimOtpOutboxItem,
} from "@/lib/messaging/phone-sim-otp";

const updateOutboxSchema = z.object({
  id: z.string().min(1),
  action: z.enum(["mark_sent", "delete"]),
});

async function requireExclusiveSuperAdmin() {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return { ok: false as const, status: 401, error: "Unauthorized" };
  }
  if (!isAuthorizedSuperAdminIdentity(ctx.email, ctx.phoneE164)) {
    return { ok: false as const, status: 403, error: "Forbidden" };
  }
  return { ok: true as const };
}

export async function GET() {
  const auth = await requireExclusiveSuperAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const [gateway, items] = await Promise.all([
    Promise.resolve(getPhoneSimGatewayConfig()),
    listSimOtpOutbox(),
  ]);

  return NextResponse.json({ gateway, items });
}

export async function PATCH(request: Request) {
  const auth = await requireExclusiveSuperAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = updateOutboxSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid outbox update." },
      { status: 400 }
    );
  }

  const items = await updateSimOtpOutboxItem(parsed.data);
  return NextResponse.json({ ok: true, items });
}
