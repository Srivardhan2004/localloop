import { AdminAiAdvisorPanel } from "@/components/admin/admin-ai-advisor-panel";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { SUPER_ADMIN_NAV } from "@/lib/admin/nav";
import { answerAdminCopilot } from "@/lib/ai/copilot";
import { getConfiguredAiModelInfo } from "@/lib/ai/gemini";
import { buildSupervisorReport } from "@/lib/ai/supervisor";
import { requireRole } from "@/lib/auth/rbac";
import { parseCustomRequestsSetting } from "@/lib/custom-requests/store";
import {
  getPhoneSimGatewayConfig,
  getWhatsAppOtpGatewayConfig,
} from "@/lib/messaging/phone-sim-otp";
import { createAdminClient } from "@/lib/supabase/admin";

export const instant = false;

export default async function SuperAdminAssistantPage() {
  const user = await requireRole("super_admin");
  const admin = createAdminClient();

  const [bizRes, custRes, crmRes, salesRes, subsRes, ticketsRes, settingsRes] =
    await Promise.all([
      admin.from("businesses").select("id, name, city, approval_status"),
      admin.from("customers").select("id", { count: "exact", head: true }),
      admin
        .from("customer_business_links")
        .select("customer_user_id", { count: "exact", head: true })
        .is("customer_user_id", null),
      admin.from("sales").select("total_amount, payment_status"),
      admin.from("subscriptions").select("status, amount_inr, billing_cycle"),
      admin
        .from("support_tickets")
        .select("subject")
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

  const bizRows = bizRes.data ?? [];
  const pendingBusinesses = bizRows
    .filter((b) => b.approval_status === "pending")
    .map((b) => ({ name: b.name, city: b.city }));

  const gmv = (salesRes.data ?? [])
    .filter((s) => s.payment_status !== "refunded")
    .reduce((sum, s) => sum + (Number(s.total_amount) || 0), 0);

  const allSubs = subsRes.error ? [] : subsRes.data ?? [];
  const activeSubs = allSubs.filter((s) => s.status === "active");
  const pendingSubs = allSubs.filter((s) => s.status === "pending");
  const mrr = activeSubs.reduce(
    (sum, s) =>
      sum +
      (s.billing_cycle === "yearly"
        ? (Number(s.amount_inr) || 0) / 12
        : Number(s.amount_inr) || 0),
    0
  );

  const settingsMap = new Map(
    (settingsRes.data ?? []).map((s) => [s.key, s])
  );
  const waQueueRow = settingsMap.get("whatsapp_bridge_queue");
  const waHbRow = settingsMap.get("whatsapp_bridge_heartbeat");
  const waLastSeen =
    (waHbRow?.value as { lastSeenAt?: string } | undefined)?.lastSeenAt ??
    waHbRow?.updated_at ??
    null;
  const customReqs = parseCustomRequestsSetting(
    settingsMap.get("custom_business_requests")?.value
  );
  const openCustomCount = customReqs.filter(
    (r) => r.status === "new" || r.status === "in_review" || r.status === "implementing"
  ).length;

  const tickets = ticketsRes.error ? [] : ticketsRes.data ?? [];
  const aiInfo = getConfiguredAiModelInfo();
  const smsGw = getPhoneSimGatewayConfig();
  const waGw = getWhatsAppOtpGatewayConfig();

  const initialSupervisor = buildSupervisorReport({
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
    pendingBusinessCount: pendingBusinesses.length,
    pendingSubscriptionCount: pendingSubs.length,
    openTicketCount: tickets.length,
    openCustomRequestCount: openCustomCount,
  });

  const initialBriefing = answerAdminCopilot("explain everything and guide me", {
    totalBusinesses: bizRows.length,
    approvedBusinesses: bizRows.filter((b) => b.approval_status === "approved")
      .length,
    pendingBusinesses,
    totalCustomers: custRes.count ?? 0,
    crmWalkInCustomers: crmRes.count ?? 0,
    businessGmvProcessed: Math.round(gmv * 100) / 100,
    platformMrr: Math.round(mrr * 100) / 100,
    openTicketsCount: tickets.length,
    openTicketSubjects: tickets.map((t) => t.subject),
    activeSubscriptionsCount: activeSubs.length,
    pendingSubscriptionsCount: pendingSubs.length,
    smsGatewayActive: smsGw.isConfigured,
    whatsappGatewayActive: waGw.isConfigured,
  });

  return (
    <DashboardShell
      role="super_admin"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel="Super Admin Console"
      title="AI Admin Guide & Supervisor"
      subtitle="Live AI platform monitor, health diagnostics & step-by-step Super Admin guide"
      navItems={SUPER_ADMIN_NAV}
    >
      <AdminAiAdvisorPanel
        initialSupervisor={initialSupervisor}
        initialBriefing={{
          answer: initialBriefing.answer,
          highlights: initialBriefing.highlights,
        }}
      />
    </DashboardShell>
  );
}
