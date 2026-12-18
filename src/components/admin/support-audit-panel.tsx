"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  LifeBuoy,
  Settings2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface TicketRow {
  id: string;
  subject: string;
  description: string;
  priority: "low" | "normal" | "high" | "urgent";
  status: "open" | "in_review" | "resolved" | "closed";
  admin_notes: string | null;
  created_at: string;
  businesses: { name: string } | Array<{ name: string }> | null;
  user_profiles:
    | { full_name: string; email: string | null }
    | Array<{ full_name: string; email: string | null }>
    | null;
}

interface AuditLogRow {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
  businesses: { name: string } | Array<{ name: string }> | null;
  user_profiles:
    | { full_name: string; email: string | null }
    | Array<{ full_name: string; email: string | null }>
    | null;
}

interface PilotConfig {
  pilot_enabled: boolean;
  auto_approve_businesses: boolean;
  default_daily_message_limit: number;
  require_admin_approval: boolean;
}

interface PlatformReleaseRecord {
  id: string;
  version: string;
  title: string;
  notes: string;
  commitRef?: string | null;
  dataPreserved: boolean;
  deployedBy: string;
  deployedAt: string;
}

export function SupportAuditPanel() {
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [releaseHistory, setReleaseHistory] = useState<PlatformReleaseRecord[]>(
    []
  );
  const [relVersion, setRelVersion] = useState("");
  const [relTitle, setRelTitle] = useState("");
  const [relNotes, setRelNotes] = useState("");
  const [relCommit, setRelCommit] = useState("");
  const [pilotConfig, setPilotConfig] = useState<PilotConfig>({
    pilot_enabled: true,
    auto_approve_businesses: false,
    default_daily_message_limit: 500,
    require_admin_approval: true,
  });
  const [loading, setLoading] = useState(true);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  async function refreshData() {
    try {
      const res = await fetch("/api/admin/support");
      const json = await res.json();
      if (!res.ok) {
        if (json.migrationMissing) setMigrationMissing(true);
        if (json.auditLogs) setAuditLogs(json.auditLogs);
        setError(json.error ?? "Failed to load admin support console.");
      } else {
        setMigrationMissing(false);
        setError(null);
        setTickets(json.tickets ?? []);
        setAuditLogs(json.auditLogs ?? []);
        setReleaseHistory(json.releaseHistory ?? []);
        if (json.pilotConfig) setPilotConfig(json.pilotConfig);
      }
    } catch {
      setError("Network error loading support console.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/admin/support");
        const json = await res.json();
        if (!active) return;
        if (!res.ok) {
          if (json.migrationMissing) setMigrationMissing(true);
          if (json.auditLogs) setAuditLogs(json.auditLogs);
          setError(json.error ?? "Failed to load admin support console.");
        } else {
          setMigrationMissing(false);
          setTickets(json.tickets ?? []);
          setAuditLogs(json.auditLogs ?? []);
          setReleaseHistory(json.releaseHistory ?? []);
          if (json.pilotConfig) setPilotConfig(json.pilotConfig);
        }
      } catch {
        if (active) setError("Network error loading support console.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function logPlatformRelease(e: React.FormEvent) {
    e.preventDefault();
    setBusyId("log_release");
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/support", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "log_release",
          version: relVersion,
          title: relTitle,
          notes: relNotes,
          commitRef: relCommit,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to log platform release.");
      } else {
        setReleaseHistory(json.releaseHistory ?? []);
        setRelVersion("");
        setRelTitle("");
        setRelNotes("");
        setRelCommit("");
        setNotice("Platform application update recorded in Admin Portal.");
        await refreshData();
      }
    } catch {
      setError("Network error recording platform update.");
    } finally {
      setBusyId(null);
    }
  }

  async function savePilotSettings(e: React.FormEvent) {
    e.preventDefault();
    setBusyId("pilot_config");
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/support", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pilotEnabled: pilotConfig.pilot_enabled,
          autoApproveBusinesses: pilotConfig.auto_approve_businesses,
          defaultDailyMessageLimit: pilotConfig.default_daily_message_limit,
          requireAdminApproval: pilotConfig.require_admin_approval,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to update platform configuration.");
      } else {
        setNotice("Platform pilot configuration updated.");
        await refreshData();
      }
    } catch {
      setError("Network error updating configuration.");
    } finally {
      setBusyId(null);
    }
  }

  async function updateTicket(
    ticketId: string,
    status: TicketRow["status"]
  ) {
    setBusyId(ticketId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/support", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticketId,
          status,
          adminNotes: notesDraft[ticketId] ?? "",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to update ticket.");
      } else {
        setNotice(`Support ticket marked as ${status}.`);
        await refreshData();
      }
    } catch {
      setError("Network error updating ticket.");
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-slate-500">
          Loading support queue, pilot settings & audit logs...
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {migrationMissing && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Phase 10 SQL Migration Required</p>
            <p className="mt-0.5 text-xs">
              Run{" "}
              <code>supabase/migrations/0010_phase10_super_admin.sql</code> in
              Supabase SQL Editor, then refresh.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Platform Pilot Settings */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Settings2 className="h-4 w-4 text-indigo-600" />
            <h2 className="font-semibold">
              Platform Configuration (Pilot Controls)
            </h2>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={savePilotSettings} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={pilotConfig.pilot_enabled}
                  onChange={(e) =>
                    setPilotConfig((p) => ({
                      ...p,
                      pilot_enabled: e.target.checked,
                    }))
                  }
                />
                Free Pilot Mode Active
              </label>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={pilotConfig.require_admin_approval}
                  onChange={(e) =>
                    setPilotConfig((p) => ({
                      ...p,
                      require_admin_approval: e.target.checked,
                    }))
                  }
                />
                Require Admin Approval
              </label>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={pilotConfig.auto_approve_businesses}
                  onChange={(e) =>
                    setPilotConfig((p) => ({
                      ...p,
                      auto_approve_businesses: e.target.checked,
                    }))
                  }
                />
                Auto-Approve Businesses
              </label>

              <div>
                <label className="mb-1 block text-xs font-medium">
                  Daily Message Quota / Business
                </label>
                <Input
                  type="number"
                  min={10}
                  max={10000}
                  value={pilotConfig.default_daily_message_limit}
                  onChange={(e) =>
                    setPilotConfig((p) => ({
                      ...p,
                      default_daily_message_limit: Number(e.target.value) || 500,
                    }))
                  }
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                disabled={busyId === "pilot_config" || migrationMissing}
              >
                Save Platform Configuration
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Platform App Releases & Data Preservation Log */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold">
                Platform App Updates &amp; Release History ({releaseHistory.length})
              </h2>
              <p className="text-xs text-slate-500">
                Pushing UI/code updates to GitHub &amp; Vercel updates the app while
                keeping all existing Supabase businesses, stock, customers, and
                bills untouched.
              </p>
            </div>
            <Badge variant="success">Database Data Preserved Across Updates</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={logPlatformRelease}
            className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/40 sm:grid-cols-2"
          >
            <Input
              placeholder="Version (e.g. v1.2.0)"
              value={relVersion}
              onChange={(e) => setRelVersion(e.target.value)}
              required
            />
            <Input
              placeholder="Git commit / tag (optional, e.g. master)"
              value={relCommit}
              onChange={(e) => setRelCommit(e.target.value)}
            />
            <Input
              placeholder="Update title (e.g. Added custom QR upload)"
              value={relTitle}
              onChange={(e) => setRelTitle(e.target.value)}
              className="sm:col-span-2"
              required
            />
            <Input
              placeholder="Summary of changes..."
              value={relNotes}
              onChange={(e) => setRelNotes(e.target.value)}
              className="sm:col-span-2"
              required
            />
            <div className="sm:col-span-2 flex justify-end">
              <Button
                type="submit"
                size="sm"
                disabled={busyId === "log_release" || migrationMissing}
              >
                {busyId === "log_release"
                  ? "Recording Update..."
                  : "Record App Update in Admin Portal"}
              </Button>
            </div>
          </form>

          <div className="space-y-2">
            {releaseHistory.map((rel) => (
              <div
                key={rel.id}
                className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="info">{rel.version}</Badge>
                    <span className="font-semibold">{rel.title}</span>
                    {rel.commitRef && (
                      <Badge variant="default">{rel.commitRef}</Badge>
                    )}
                    {rel.dataPreserved && (
                      <Badge variant="success">DB Preserved</Badge>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {new Date(rel.deployedAt).toLocaleString("en-IN")} ·{" "}
                    {rel.deployedBy}
                  </span>
                </div>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  {rel.notes}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Support Queue */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <LifeBuoy className="h-4 w-4 text-indigo-600" />
            <h2 className="font-semibold">
              Support Tickets ({tickets.length})
            </h2>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {tickets.length === 0 ? (
            <p className="text-sm text-slate-500">
              No support tickets submitted yet.
            </p>
          ) : (
            tickets.map((t) => {
              const reporter = Array.isArray(t.user_profiles)
                ? t.user_profiles[0]
                : t.user_profiles;
              const biz = Array.isArray(t.businesses)
                ? t.businesses[0]
                : t.businesses;
              return (
                <div
                  key={t.id}
                  className="space-y-2 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">{t.subject}</span>
                      <Badge
                        variant={
                          t.status === "resolved" || t.status === "closed"
                            ? "success"
                            : "warning"
                        }
                      >
                        {t.status}
                      </Badge>
                      <Badge variant="default">{t.priority}</Badge>
                      {biz?.name && <Badge variant="info">{biz.name}</Badge>}
                    </div>
                    <span className="text-slate-400">
                      {new Date(t.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">
                    {t.description}
                  </p>
                  <p className="text-slate-500">
                    Reporter: {reporter?.full_name ?? "User"} (
                    {reporter?.email ?? "no email"})
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Input
                      value={notesDraft[t.id] ?? t.admin_notes ?? ""}
                      onChange={(e) =>
                        setNotesDraft((p) => ({ ...p, [t.id]: e.target.value }))
                      }
                      placeholder="Add internal resolution note..."
                      className="flex-1 min-w-[200px]"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === t.id}
                      onClick={() => updateTicket(t.id, "in_review")}
                    >
                      In Review
                    </Button>
                    <Button
                      size="sm"
                      disabled={busyId === t.id}
                      onClick={() => updateTicket(t.id, "resolved")}
                    >
                      Mark Resolved
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Audit Logs */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-indigo-600" />
            <h2 className="font-semibold">Recent Platform Audit Logs</h2>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {auditLogs.length === 0 ? (
            <p className="text-sm text-slate-500">No audit entries yet.</p>
          ) : (
            auditLogs.map((log) => {
              const actor = Array.isArray(log.user_profiles)
                ? log.user_profiles[0]
                : log.user_profiles;
              const biz = Array.isArray(log.businesses)
                ? log.businesses[0]
                : log.businesses;
              return (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                >
                  <div>
                    <span className="font-semibold">{log.action}</span>
                    {biz?.name && (
                      <span className="text-slate-500"> · {biz.name}</span>
                    )}
                    <span className="text-slate-500">
                      {" "}
                      · by {actor?.full_name ?? "System"}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {new Date(log.created_at).toLocaleString()}
                  </span>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
