import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { isAuthorizedSuperAdminIdentity } from "@/lib/auth/super-admin";
import {
  getPhoneSimGatewayConfig,
  getWhatsAppOtpGatewayConfig,
  listAutomatedOtpLogs,
} from "@/lib/messaging/phone-sim-otp";

export async function GET() {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isAuthorizedSuperAdminIdentity(ctx.email, ctx.phoneE164)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [gateway, whatsappGateway, logs] = await Promise.all([
    Promise.resolve(getPhoneSimGatewayConfig()),
    Promise.resolve(getWhatsAppOtpGatewayConfig()),
    listAutomatedOtpLogs(),
  ]);

  return NextResponse.json({ gateway, whatsappGateway, logs });
}
