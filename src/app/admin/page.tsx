import Link from "next/link";
import {
  ArrowRight,
  Download,
  FileSpreadsheet,
  MessageCircle,
  Smartphone,
  Users,
} from "lucide-react";
import { AdminAiAdvisorPanel } from "@/components/admin/admin-ai-advisor-panel";
import {
  BusinessApprovalsPanel,
  type AdminBusinessRow,
} from "@/components/admin/business-approvals-panel";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SUPER_ADMIN_NAV } from "@/lib/admin/nav";
import { answerAdminCopilot } from "@/lib/ai/copilot";
import { requireRole } from "@/lib/auth/rbac";
import {
  getPhoneSimGatewayConfig,
  getWhatsAppOtpGatewayConfig,
  listAutomatedOtpLogs,
} from "@/lib/messaging/phone-sim-otp";
import { createAdminClient } from "@/lib/supabase/admin";

export const instant = false;

export default async function SuperAdminDashboardPage() {
  const user = await requireRole("super_admin");
  const admin = createAdminClient();

  const [
    { data: businessRows },
    { data: customerRows, count: customerCount },
    { count: categoryCount },
    { data: empRows },
    { data: crmLinks },
    { data: salesRows },
    { data: subRows },
    { data: ticketRows },
    simGateway,
    whatsappGateway,
    otpLogs,
  ] = await Promise.all([
    admin
      .from("businesses")
      .select(
        "id, owner_id, name, slug, city, address, phone_e164, email, branch_count, approval_status, pilot_mode, created_at, business_categories(slug, name), user_profiles!businesses_owner_id_fkey(full_name, email, phone_e164)"
      )
      .order("created_at", { ascending: false }),
    admin
      .from("customers")
      .select(
        "id, normalized_phone, marketing_opt_in, referral_code, created_at, user_profiles!customers_id_fkey(full_name, email, is_active)",
        { count: "exact" }
      )
      .order("created_at", { ascending: false })
      .limit(20),
    admin
      .from("business_categories")
      .select("id", { count: "exact" })
      .limit(1),
    admin
      .from("business_employees")
      .select("business_id, status")
      .eq("status", "active"),
    admin
      .from("customer_business_links")
      .select(
        "business_id, customer_user_id, full_name, phone_e164, total_visits, total_spent"
      ),
    admin.from("sales").select("business_id, total_amount, payment_status"),
    admin
      .from("subscriptions")
      .select("owner_user_id, plan_code, status, amount_inr, billing_cycle"),
    admin
      .from("support_tickets")
      .select("subject")
      .in("status", ["open", "in_review"]),
    Promise.resolve(getPhoneSimGatewayConfig()),
    Promise.resolve(getWhatsAppOtpGatewayConfig()),
    listAutomatedOtpLogs(),
  ]);

  const staffCountMap = new Map<string, number>();
  for (const e of empRows ?? []) {
    staffCountMap.set(e.business_id, (staffCountMap.get(e.business_id) ?? 0) + 1);
  }

  const custCountMap = new Map<string, number>();
  const crmByUser = new Map<
    string,
    { shops: number; visits: number; spent: number }
  >();
  const crmWalkIns = new Map<
    string,
    { name: string; phone: string; shops: number; visits: number; spent: number }
  >();

  for (const l of crmLinks ?? []) {
    custCountMap.set(l.business_id, (custCountMap.get(l.business_id) ?? 0) + 1);
    if (l.customer_user_id) {
      const prev = crmByUser.get(l.customer_user_id) ?? {
        shops: 0,
        visits: 0,
        spent: 0,
      };
      prev.shops += 1;
      prev.visits += Number(l.total_visits) || 0;
      prev.spent += Number(l.total_spent) || 0;
      crmByUser.set(l.customer_user_id, prev);
    } else if (l.phone_e164) {
      const prev = crmWalkIns.get(l.phone_e164) ?? {
        name: l.full_name || "Walk-in Customer",
        phone: l.phone_e164,
        shops: 0,
        visits: 0,
        spent: 0,
      };
      prev.shops += 1;
      prev.visits += Number(l.total_visits) || 0;
      prev.spent += Number(l.total_spent) || 0;
      crmWalkIns.set(l.phone_e164, prev);
    }
  }

  const salesStatMap = new Map<string, { count: number; gmv: number }>();
  let totalGmv = 0;
  for (const s of salesRows ?? []) {
    if (s.payment_status === "refunded") continue;
    const amt = Number(s.total_amount) || 0;
    totalGmv += amt;
    const prev = salesStatMap.get(s.business_id) ?? { count: 0, gmv: 0 };
    prev.count += 1;
    prev.gmv += amt;
    salesStatMap.set(s.business_id, prev);
  }

  const subByOwner = new Map<string, string>();
  const allSubs = subRows ?? [];
  for (const s of allSubs) {
    if (s.status === "active" && s.owner_user_id) {
      subByOwner.set(s.owner_user_id, `${s.plan_code.toUpperCase()} Active`);
    } else if (s.status === "pending" && s.owner_user_id && !subByOwner.has(s.owner_user_id)) {
      subByOwner.set(s.owner_user_id, `${s.plan_code.toUpperCase()} Pending`);
    }
  }

  const businesses: AdminBusinessRow[] = (businessRows ?? []).map((b) => {
    const cat = Array.isArray(b.business_categories)
      ? b.business_categories[0]
      : b.business_categories;
    const owner = Array.isArray(b.user_profiles)
      ? b.user_profiles[0]
      : b.user_profiles;
    const salesStat = salesStatMap.get(b.id) ?? { count: 0, gmv: 0 };

    return {
      id: b.id,
      name: b.name,
      slug: b.slug,
      city: b.city,
      address: b.address,
      phone_e164: b.phone_e164,
      email: b.email,
      branch_count: b.branch_count,
      approval_status: b.approval_status,
      pilot_mode: b.pilot_mode,
      created_at: b.created_at,
      category_slug: cat?.slug ?? null,
      category_name: cat?.name ?? "Uncategorized",
      owner_name: owner?.full_name ?? "Owner",
      owner_email: owner?.email ?? null,
      owner_phone: owner?.phone_e164 ?? null,
      staff_count: staffCountMap.get(b.id) ?? 0,
      customers_count: custCountMap.get(b.id) ?? 0,
      sales_count: salesStat.count,
      gmv_total: Math.round(salesStat.gmv * 100) / 100,
      plan_label: subByOwner.get(b.owner_id) ?? (b.pilot_mode ? "Free Pilot" : "Standard"),
    };
  });

  const customerDirectory = [
    ...(customerRows ?? []).map((c) => {
      const profile = Array.isArray(c.user_profiles)
        ? c.user_profiles[0]
        : c.user_profiles;
      const stats = crmByUser.get(c.id) ?? { shops: 0, visits: 0, spent: 0 };
      return {
        id: c.id,
        name: profile?.full_name ?? "Customer",
        phone: c.normalized_phone ?? "N/A",
        email: profile?.email ?? null,
        type: "Registered App" as const,
        shopsCount: stats.shops,
        visits: stats.visits,
        spent: Math.round(stats.spent * 100) / 100,
      };
    }),
    ...Array.from(crmWalkIns.values()).map((w) => ({
      id: `crm:${w.phone}`,
      name: w.name,
      phone: w.phone,
      email: null,
      type: "Shop CRM" as const,
      shopsCount: w.shops,
      visits: w.visits,
      spent: Math.round(w.spent * 100) / 100,
    })),
  ].sort((a, b) => b.spent - a.spent);

  const pendingBusinesses = businesses.filter(
    (b) => b.approval_status === "pending"
  );
  const approvedCount = businesses.filter(
    (b) => b.approval_status === "approved"
  ).length;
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

  const initialBriefing = answerAdminCopilot("explain everything and guide me", {
    totalBusinesses: businesses.length,
    approvedBusinesses: approvedCount,
    pendingBusinesses: pendingBusinesses.map((b) => ({
      name: b.name,
      city: b.city,
    })),
    totalCustomers: customerCount ?? 0,
    crmWalkInCustomers: crmWalkIns.size,
    businessGmvProcessed: Math.round(totalGmv * 100) / 100,
    platformMrr: Math.round(mrr * 100) / 100,
    openTicketsCount: (ticketRows ?? []).length,
    openTicketSubjects: (ticketRows ?? []).map((t) => t.subject),
    activeSubscriptionsCount: activeSubs.length,
    pendingSubscriptionsCount: pendingSubs.length,
    smsGatewayActive: simGateway.isConfigured,
    whatsappGatewayActive: whatsappGateway.isConfigured,
  });

  return (
    <DashboardShell
      role="super_admin"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel="Super Admin Console"
      title="Platform Governance, Businesses, Customers & AI Guide"
      subtitle="Full visibility into local businesses, customers, subscriptions, OTP messaging, and AI-guided admin workflows"
      navItems={SUPER_ADMIN_NAV}
    >
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Total Businesses
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{businesses.length}</p>
            <p className="mt-1 text-xs text-[#b198d4]">
              ₹{Math.round(totalGmv).toLocaleString("en-IN")} total GMV
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Pending Approval
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-amber-600">
              {pendingBusinesses.length}
            </p>
            <p className="mt-1 text-xs text-[#b198d4]">
              {approvedCount} approved live
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Customers (App + CRM)
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-emerald-500">
              {(customerCount ?? 0) + crmWalkIns.size}
            </p>
            <p className="mt-1 text-xs text-[#b198d4]">
              {customerCount ?? 0} app · {crmWalkIns.size} walk-in CRM
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              MRR / Categories
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">
              ₹{Math.round(mrr).toLocaleString("en-IN")}
              <span className="text-sm font-normal text-slate-400">
                {" "}
                / {categoryCount ?? 0} cats
              </span>
            </p>
            <p className="mt-1 text-xs text-[#b198d4]">
              {activeSubs.length} active plans
            </p>
          </CardContent>
        </Card>
      </div>

      <AdminAiAdvisorPanel
        compact
        initialBriefing={{
          answer: initialBriefing.answer,
          highlights: initialBriefing.highlights,
        }}
      />

      <Card className="mb-6 border-blue-200 dark:border-purple-500/35">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="ll-logo-badge flex h-9 w-9 items-center justify-center rounded-xl">
              <Smartphone className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                OTP, SMS &amp; WhatsApp Messaging Console ({otpLogs.length}{" "}
                recent)
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <Badge variant={simGateway.isConfigured ? "success" : "warning"}>
                  {simGateway.isConfigured
                    ? `SMS Auto-Active (${simGateway.senderPhone})`
                    : "SMS Off"}
                </Badge>
                <Badge
                  variant={
                    whatsappGateway.isConfigured ? "success" : "warning"
                  }
                >
                  <MessageCircle className="mr-1 h-3 w-3" />
                  {whatsappGateway.isConfigured
                    ? "WhatsApp Auto-Active"
                    : "WhatsApp Off"}
                </Badge>
              </div>
            </div>
          </div>

          <Link
            href="/admin/otp-logs"
            className="ll-cta-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
          >
            Open OTP &amp; Login Logs
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardContent>
      </Card>

      <Card className="mb-6 border-emerald-200 dark:border-purple-500/35">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
          <div className="flex items-start gap-3">
            <div className="ll-logo-badge flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                Super Admin Excel Directory Export (.xlsx)
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-[#c7b8e8]">
                Download live Excel spreadsheets of all Customers (App &amp;
                Walk-in CRM), Business Owners &amp; Shops, and Business Staff.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/api/admin/export?scope=all"
              download
              className="ll-cta-primary inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" />
              All Data (3-Sheet .xlsx)
            </a>
            <a
              href="/api/admin/export?scope=customers"
              download
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-purple-500/35 dark:bg-[#090611] dark:text-yellow-300 dark:hover:bg-purple-500/15"
            >
              <Download className="h-3.5 w-3.5" />
              Customers (.xlsx)
            </a>
            <a
              href="/api/admin/export?scope=businesses"
              download
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-purple-500/35 dark:bg-[#090611] dark:text-yellow-300 dark:hover:bg-purple-500/15"
            >
              <Download className="h-3.5 w-3.5" />
              Businesses &amp; Owners (.xlsx)
            </a>
            <a
              href="/api/admin/export?scope=staff"
              download
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-purple-500/35 dark:bg-[#090611] dark:text-yellow-300 dark:hover:bg-purple-500/15"
            >
              <Download className="h-3.5 w-3.5" />
              Staff Roster (.xlsx)
            </a>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-6">
        <BusinessApprovalsPanel initialBusinesses={businesses} />

        <Card className="border-slate-200 dark:border-purple-500/30">
          <CardHeader className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Users className="h-5 w-5 text-blue-600 dark:text-yellow-400" />
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Platform Customer Details ({customerDirectory.length} shown)
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#c7b8e8]">
                  Registered customer accounts and shop walk-in CRM buyers sorted
                  by total spend.
                </p>
              </div>
            </div>
            <Link
              href="/admin/customers"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-purple-500/35 dark:bg-[#090611] dark:text-yellow-300 dark:hover:bg-purple-500/15"
            >
              Inspect All Customer Orders &amp; Moderation
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {customerDirectory.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#9e8ec2]">
                No customers recorded yet.
              </p>
            ) : (
              customerDirectory.slice(0, 8).map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-purple-500/25 dark:bg-[#090611]"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">{c.name}</span>
                      <Badge
                        variant={
                          c.type === "Registered App" ? "success" : "info"
                        }
                      >
                        {c.type}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-slate-500 dark:text-[#9e8ec2]">
                      {c.phone}
                      {c.email ? ` · ${c.email}` : ""} · Shops: {c.shopsCount} ·
                      Visits: {c.visits}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-slate-900 dark:text-yellow-300">
                      ₹{c.spent.toLocaleString("en-IN")}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-[#9e8ec2]">Lifetime Spend</p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
