"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Download, LifeBuoy, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export function AccountDataControlsCard({
  allowExport = false,
}: {
  allowExport?: boolean;
}) {
  const router = useRouter();
  const [confirmText, setConfirmText] = useState("");
  const [reason, setReason] = useState("");
  const [deactivating, setDeactivating] = useState(false);
  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketBody, setTicketBody] = useState("");
  const [sendingTicket, setSendingTicket] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function handleSubmitTicket(e: React.FormEvent) {
    e.preventDefault();
    setSendingTicket(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch("/api/admin/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: ticketSubject,
          description: ticketBody,
          priority: "normal",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json.error ?? "Failed to submit support request.");
      } else {
        setMsg("Support ticket submitted to LocalLoop Admin.");
        setTicketSubject("");
        setTicketBody("");
      }
    } catch {
      setErr("Network error submitting support request.");
    } finally {
      setSendingTicket(false);
    }
  }

  async function handleDeactivate(e: React.FormEvent) {
    e.preventDefault();
    setDeactivating(true);
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmationText: confirmText,
          reason,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json.error ?? "Unable to deactivate account.");
      } else {
        router.push("/login");
        router.refresh();
      }
    } catch {
      setErr("Network error during account deactivation.");
    } finally {
      setDeactivating(false);
    }
  }

  return (
    <div className="space-y-6">
      {err && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {err}
        </div>
      )}
      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {msg}
        </div>
      )}

      {allowExport && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Download className="h-4 w-4 text-indigo-600" />
              <h2 className="font-semibold">Business Data Backup & Export</h2>
            </div>
            <p className="text-xs text-slate-500">
              Download a JSON backup of your business profile, products,
              batches, suppliers, purchases, expenses, sales, CRM customers, and
              loyalty programs.
            </p>
          </CardHeader>
          <CardContent>
            <a href="/api/vendor/export" download>
              <Button type="button" variant="outline">
                <Download className="h-4 w-4" />
                Download Complete JSON Backup
              </Button>
            </a>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <LifeBuoy className="h-4 w-4 text-indigo-600" />
            <h2 className="font-semibold">Contact LocalLoop Support</h2>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmitTicket} className="space-y-3">
            <Input
              required
              value={ticketSubject}
              onChange={(e) => setTicketSubject(e.target.value)}
              placeholder="Subject (e.g., Need help with branch setup)"
            />
            <textarea
              required
              rows={2}
              value={ticketBody}
              onChange={(e) => setTicketBody(e.target.value)}
              placeholder="Describe how the LocalLoop team can help..."
              className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <Button type="submit" size="sm" variant="outline" disabled={sendingTicket}>
              {sendingTicket ? "Sending..." : "Submit Support Ticket"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="border-rose-200 dark:border-rose-900/60">
        <CardHeader>
          <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
            <AlertTriangle className="h-4 w-4" />
            <h2 className="font-semibold">Deactivate Account</h2>
          </div>
          <p className="text-xs text-slate-500">
            Deactivates your login, pauses business operations (if owner), and
            revokes all marketing consents immediately.
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleDeactivate} className="flex flex-wrap gap-2">
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason (optional)"
              className="flex-1 min-w-[180px]"
            />
            <Input
              required
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder='Type "DELETE" to confirm'
              className="w-48"
            />
            <Button type="submit" variant="danger" disabled={deactivating}>
              <Trash2 className="h-4 w-4" />
              {deactivating ? "Deactivating..." : "Deactivate"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
