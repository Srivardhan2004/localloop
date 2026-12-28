export type SupervisorCheckStatus = "healthy" | "warning" | "offline";

export interface SupervisorCheckItem {
  id: string;
  label: string;
  status: SupervisorCheckStatus;
  detail: string;
}

export interface SupervisorReport {
  overallStatus: SupervisorCheckStatus;
  aiEngineLabel: string;
  geminiConfigured: boolean;
  checks: SupervisorCheckItem[];
  canDoNow: string[];
  cannotDoAlone: string[];
  generatedAt: string;
}

export interface SupervisorTelemetryInput {
  geminiConfigured: boolean;
  geminiModel: string;
  dbReachable: boolean;
  smsConfigured: boolean;
  whatsappConfigured: boolean;
  whatsappProvider: string;
  queuedWhatsAppCount: number;
  whatsappBridgeOnline?: boolean;
  whatsappBridgeLastSeenAt?: string | null;
  pendingBusinessCount: number;
  pendingSubscriptionCount: number;
  openTicketCount: number;
  openCustomRequestCount: number;
}

export function isWhatsAppBridgeOnline(lastSeenAt?: string | null): boolean {
  if (!lastSeenAt) return false;
  const ts = new Date(lastSeenAt).getTime();
  return Number.isFinite(ts) && Date.now() - ts < 90_000;
}

export function buildSupervisorReport(
  input: SupervisorTelemetryInput
): SupervisorReport {
  const bridgeOnline =
    input.whatsappBridgeOnline !== undefined
      ? input.whatsappBridgeOnline
      : isWhatsAppBridgeOnline(input.whatsappBridgeLastSeenAt);
  const checks: SupervisorCheckItem[] = [
    {
      id: "ai_model",
      label: "In-App AI Model",
      status: input.geminiConfigured ? "healthy" : "warning",
      detail: input.geminiConfigured
        ? `${input.geminiModel} active with 5.5s timeout + instant SQL fallback`
        : "Running local grounded_sql regex engine only (add GEMINI_API_KEY in Vercel to enable free-form Gemini replies)",
    },
    {
      id: "supabase_db",
      label: "Supabase Database & Auth",
      status: input.dbReachable ? "healthy" : "offline",
      detail: input.dbReachable
        ? "Connected and responding cleanly"
        : "Database unreachable — check Supabase URL/service key",
    },
    {
      id: "sms_gateway",
      label: "Phone SIM SMS (SMSGate)",
      status: input.smsConfigured ? "healthy" : "warning",
      detail: input.smsConfigured
        ? "SMSGate active with priority=100 fast dispatch"
        : "SMS_GATEWAY env vars missing",
    },
    {
      id: "whatsapp_gateway",
      label: "WhatsApp / OpenWA-OTP Bridge",
      status: !input.whatsappConfigured
        ? "warning"
        : input.whatsappProvider === "bridge_queue" && !bridgeOnline
          ? "offline"
          : "healthy",
      detail: !input.whatsappConfigured
        ? "WhatsApp bridge secret/OpenWA URL not configured"
        : input.whatsappProvider === "bridge_queue" && !bridgeOnline
          ? `Bridge OFFLINE (last heartbeat: ${input.whatsappBridgeLastSeenAt ? new Date(input.whatsappBridgeLastSeenAt).toLocaleString("en-IN") : "never"}) · ${input.queuedWhatsAppCount} receipt/OTP(s) waiting in queue! Start localloop-messaging-bridge or deploy OpenWA-OTP to deliver them.`
          : `Active (${input.whatsappProvider}) · ${input.queuedWhatsAppCount} message(s) waiting in queue`,
    },
    {
      id: "queues_approvals",
      label: "Approvals, UTRs & Custom Client Desk",
      status:
        input.pendingBusinessCount > 0 ||
        input.pendingSubscriptionCount > 0 ||
        input.openCustomRequestCount > 0
          ? "warning"
          : "healthy",
      detail: `${input.pendingBusinessCount} pending shops · ${input.pendingSubscriptionCount} pending UTRs · ${input.openCustomRequestCount} open custom client request(s) · ${input.openTicketCount} support ticket(s)`,
    },
  ];

  const hasOffline = checks.some((c) => c.status === "offline");
  const hasWarning = checks.some((c) => c.status === "warning");

  return {
    overallStatus: hasOffline ? "offline" : hasWarning ? "warning" : "healthy",
    aiEngineLabel: input.geminiConfigured
      ? `${input.geminiModel} + Grounded SQL`
      : "Local Grounded SQL (Deterministic)",
    geminiConfigured: input.geminiConfigured,
    checks,
    canDoNow: [
      "Supervise live platform health: DB, SMSGate, WhatsApp/OpenWA-OTP queue backlog, pending shop approvals & UTR payments",
      "Explain any business net worth, stock valuation, staff sales performance, customer spend, or platform MRR vs GMV in real time",
      "Insert products into shop inventory via natural language (Owner/permitted Staff) & summarize expiring stock / inactive CRM buyers",
      "Track Custom Business requests, summarize client requirements, and draft implementation checklists inside Custom Client Desk",
    ],
    cannotDoAlone: [
      "Cannot edit source code files, install packages, run builds, or push GitHub/Vercel updates directly (only Antigravity IDE + you can deploy code changes)",
      "Cannot approve paid money/UTR transfers automatically without your manual bank verification in /admin/subscriptions",
      "Cannot scan WhatsApp 8-digit pairing/QR codes physically or keep your local PC powered on when offline",
      "Cannot answer unscripted open-ended questions smartly while GEMINI_API_KEY is missing from Vercel Environment Variables",
    ],
    generatedAt: new Date().toISOString(),
  };
}
