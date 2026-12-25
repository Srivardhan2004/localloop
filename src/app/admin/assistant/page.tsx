import { AdminAiAdvisorPanel } from "@/components/admin/admin-ai-advisor-panel";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { SUPER_ADMIN_NAV } from "@/lib/admin/nav";
import { answerAdminCopilot } from "@/lib/ai/copilot";
import { requireRole } from "@/lib/auth/rbac";
import {
  getPhoneSimGatewayConfig,
  getWhatsAppOtpGatewayConfig,
} from "@/lib/messaging/phone-sim-otp";
import { createAdminClient } from "@/lib/supabase/admin";

export const instant = false;

export default async function SuperAdminAssistantPage() {
  const user = await requireRole("super_admin");
  const admin = createAdminClient();

  const [bizRes, custRes, crmRes, salesRes, subsRes, ticketsRes] =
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

  const tickets = ticketsRes.error ? [] : ticketsRes.data ?? [];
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
    smsGatewayActive: getPhoneSimGatewayConfig().isConfigured,
    whatsappGatewayActive: getWhatsAppOtpGatewayConfig().isConfigured,
  });

  return (
    <DashboardShell
      role="super_admin"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel="Super Admin Console"
      title="AI Admin Guide & Platform Advisor"
      subtitle="Interactive AI model that explains all platform data and guides every Super Admin action"
      navItems={SUPER_ADMIN_NAV}
    >
      <AdminAiAdvisorPanel
        initialBriefing={{
          answer: initialBriefing.answer,
          highlights: initialBriefing.highlights,
        }}
      />
    </DashboardShell>
  );
}
