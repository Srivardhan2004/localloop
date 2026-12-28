import { CustomDeskPanel } from "@/components/admin/custom-desk-panel";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { SUPER_ADMIN_NAV } from "@/lib/admin/nav";
import { getConfiguredAiModelInfo } from "@/lib/ai/gemini";
import { buildSupervisorReport } from "@/lib/ai/supervisor";
import { requireRole } from "@/lib/auth/rbac";
import {
  parseCustomRequestsSetting,
  sortCustomRequestsNewestFirst,
} from "@/lib/custom-requests/store";
import {
  getPhoneSimGatewayConfig,
  getWhatsAppOtpGatewayConfig,
} from "@/lib/messaging/phone-sim-otp";
import { createAdminClient } from "@/lib/supabase/admin";

export const instant = false;

export default async function SuperAdminCustomDeskPage() {
  const user = await requireRole("super_admin");
  const admin = createAdminClient();

  const [settingsRes, bizRes, catRes, subRes, ticketRes] = await Promise.all([
    admin
      .from("platform_settings")
      .select("key, value, updated_at")
      .in("key", [
        "custom_business_requests",
        "whatsapp_bridge_queue",
        "whatsapp_bridge_heartbeat",
      ]),
    admin
      .from("businesses")
      .select("id, name, slug, city, approval_status, enabled_modules")
      .order("created_at", { ascending: false })
      .limit(200),
    admin
      .from("business_categories")
      .select("id, slug, name")
      .eq("is_active", true)
      .order("name", { ascending: true }),
    admin
      .from("subscriptions")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
    admin
      .from("support_tickets")
      .select("id", { count: "exact", head: true })
      .in("status", ["open", "in_review"]),
  ]);

  const settingsMap = new Map(
    (settingsRes.data ?? []).map((s) => [s.key, s])
  );
  const requests = sortCustomRequestsNewestFirst(
    parseCustomRequestsSetting(settingsMap.get("custom_business_requests")?.value)
  );
  const waQueueRow = settingsMap.get("whatsapp_bridge_queue");
  const waHbRow = settingsMap.get("whatsapp_bridge_heartbeat");
  const waLastSeen =
    (waHbRow?.value as { lastSeenAt?: string } | undefined)?.lastSeenAt ??
    waHbRow?.updated_at ??
    null;

  const aiInfo = getConfiguredAiModelInfo();
  const smsGw = getPhoneSimGatewayConfig();
  const waGw = getWhatsAppOtpGatewayConfig();
  const bizRows = bizRes.data ?? [];

  const supervisor = buildSupervisorReport({
    geminiConfigured: aiInfo.geminiConfigured,
    geminiModel: aiInfo.geminiModel,
    dbReachable: !bizRes.error,
    smsConfigured: smsGw.isConfigured,
    whatsappConfigured: waGw.isConfigured,
    whatsappProvider: waGw.provider,
    queuedWhatsAppCount: Array.isArray(waQueueRow?.value)
      ? waQueueRow.value.length
      : 0,
    whatsappBridgeLastSeenAt: waLastSeen,
    pendingBusinessCount: bizRows.filter((b) => b.approval_status === "pending")
      .length,
    pendingSubscriptionCount: subRes.count ?? 0,
    openTicketCount: ticketRes.count ?? 0,
    openCustomRequestCount: requests.filter(
      (r) =>
        r.status === "new" ||
        r.status === "in_review" ||
        r.status === "implementing"
    ).length,
  });

  return (
    <DashboardShell
      role="super_admin"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel="Super Admin Console"
      title="Custom Client Desk & Implementation Hub"
      subtitle="Monitor client requests, record business details & notes, build custom modules, and track live app health"
      navItems={SUPER_ADMIN_NAV}
    >
      <CustomDeskPanel
        initialRequests={requests}
        businesses={bizRows}
        categories={catRes.data ?? []}
        supervisor={supervisor}
      />
    </DashboardShell>
  );
}
