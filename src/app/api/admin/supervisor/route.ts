import { NextResponse } from "next/server";
import { getConfiguredAiModelInfo } from "@/lib/ai/gemini";
import { buildSupervisorReport } from "@/lib/ai/supervisor";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { parseCustomRequestsSetting } from "@/lib/custom-requests/store";
import {
  getPhoneSimGatewayConfig,
  getWhatsAppOtpGatewayConfig,
} from "@/lib/messaging/phone-sim-otp";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "super_admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const admin = createAdminClient();
  const aiInfo = getConfiguredAiModelInfo();
  const smsGw = getPhoneSimGatewayConfig();
  const waGw = getWhatsAppOtpGatewayConfig();

  let dbReachable = true;
  let pendingBusinessCount = 0;
  let pendingSubscriptionCount = 0;
  let openTicketCount = 0;
  let queuedWhatsAppCount = 0;
  let whatsappBridgeOnline = false;
  let whatsappBridgeLastSeenAt: string | null = null;
  let openCustomRequestCount = 0;

  try {
    const [bizRes, subRes, ticketRes, settingsRes] = await Promise.all([
      admin
        .from("businesses")
        .select("id", { count: "exact", head: true })
        .eq("approval_status", "pending"),
      admin
        .from("subscriptions")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending"),
      admin
        .from("support_tickets")
        .select("id", { count: "exact", head: true })
        .in("status", ["open", "in_review"]),
      admin
        .from("platform_settings")
        .select("key, value, updated_at")
        .in("key", [
          "whatsapp_bridge_queue",
          "whatsapp_bridge_heartbeat",
          "custom_business_requests",
        ]),
    ]);

    if (bizRes.error) dbReachable = false;
    pendingBusinessCount = bizRes.count ?? 0;
    pendingSubscriptionCount = subRes.count ?? 0;
    openTicketCount = ticketRes.count ?? 0;

    for (const row of settingsRes.data ?? []) {
      if (row.key === "whatsapp_bridge_queue") {
        queuedWhatsAppCount = Array.isArray(row.value) ? row.value.length : 0;
      }
      if (row.key === "whatsapp_bridge_heartbeat") {
        const val = row.value as { lastSeenAt?: string } | null;
        whatsappBridgeLastSeenAt = val?.lastSeenAt ?? row.updated_at ?? null;
        if (whatsappBridgeLastSeenAt) {
          whatsappBridgeOnline =
            Date.now() - new Date(whatsappBridgeLastSeenAt).getTime() < 90_000;
        }
      }
      if (row.key === "custom_business_requests") {
        const reqs = parseCustomRequestsSetting(row.value);
        openCustomRequestCount = reqs.filter(
          (r) => r.status === "new" || r.status === "in_review" || r.status === "implementing"
        ).length;
      }
    }
  } catch {
    dbReachable = false;
  }

  const report = buildSupervisorReport({
    geminiConfigured: aiInfo.geminiConfigured,
    geminiModel: aiInfo.geminiModel,
    dbReachable,
    smsConfigured: smsGw.isConfigured,
    whatsappConfigured: waGw.isConfigured,
    whatsappProvider: waGw.provider,
    queuedWhatsAppCount,
    whatsappBridgeOnline,
    whatsappBridgeLastSeenAt,
    pendingBusinessCount,
    pendingSubscriptionCount,
    openTicketCount,
    openCustomRequestCount,
  });

  return NextResponse.json({ report });
}
