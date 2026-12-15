"use client";

import { useEffect, useState } from "react";
import { Ban, RotateCcw, Search, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface AdminCustomerRow {
  id: string;
  full_name: string;
  email: string | null;
  phone_e164: string;
  is_active: boolean;
  marketing_opt_in: boolean;
  referral_code: string | null;
  shops_connected: number;
  total_visits: number;
  total_spent: number;
  loyalty_cards: number;
  last_visit_at: string | null;
}

export function CustomersMonitoringPanel() {
  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reasonDraft, setReasonDraft] = useState<Record<string, string>>({});
  const [promptId, setPromptId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/admin/customers");
        const json = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(json.error ?? "Failed to load customers.");
        } else {
          setCustomers(json.customers ?? []);
        }
      } catch {
        if (active) setError("Network error loading customers.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function updateCustomerStatus(
    customerId: string,
    action: "suspend" | "reactivate",
    reason = ""
  ) {
    setBusyId(customerId);
    setError(null);
    try {
      const res = await fetch("/api/admin/customers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId, action, reason }),
      });
      const json = await res.json();
      if (!res.ok || !json.customer) {
        setError(json.error ?? "Failed to update customer status.");
        return;
      }
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === customerId ? { ...c, is_active: json.customer.is_active } : c
        )
      );
      setPromptId(null);
    } catch {
      setError("Network error updating customer.");
    } finally {
      setBusyId(null);
    }
  }

  const filtered = customers.filter((c) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      c.full_name.toLowerCase().includes(q) ||
      c.phone_e164.toLowerCase().includes(q) ||
      (c.email ?? "").toLowerCase().includes(q)
    );
  });

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-slate-500">
          Loading platform customers...
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-indigo-600" />
            <h2 className="font-semibold">Registered Platform Customers</h2>
          </div>
          <Badge variant="info">{filtered.length} shown</Badge>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer by name, mobile, or email..."
            className="pl-9"
          />
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {filtered.length === 0 ? (
          <p className="text-sm text-slate-500">No customers matched.</p>
        ) : (
          filtered.map((c) => (
            <div
              key={c.id}
              className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{c.full_name}</span>
                    <Badge variant={c.is_active ? "success" : "danger"}>
                      {c.is_active ? "Active" : "Suspended"}
                    </Badge>
                    {c.referral_code && (
                      <Badge variant="default">Ref: {c.referral_code}</Badge>
                    )}
                  </div>
                  <p className="mt-1 text-slate-500">
                    {c.phone_e164} · {c.email ?? "No email"} · Connected shops:{" "}
                    {c.shops_connected} · Loyalty cards: {c.loyalty_cards} ·
                    Visits: {c.total_visits} · Spend: ₹
                    {c.total_spent.toLocaleString("en-IN")}
                  </p>
                </div>

                <div>
                  {c.is_active ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === c.id}
                      onClick={() => setPromptId(c.id)}
                    >
                      <Ban className="h-3.5 w-3.5" />
                      Suspend
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busyId === c.id}
                      onClick={() => updateCustomerStatus(c.id, "reactivate")}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reactivate
                    </Button>
                  )}
                </div>
              </div>

              {promptId === c.id && (
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2 dark:bg-slate-900">
                  <Input
                    value={reasonDraft[c.id] ?? ""}
                    onChange={(e) =>
                      setReasonDraft((prev) => ({
                        ...prev,
                        [c.id]: e.target.value,
                      }))
                    }
                    placeholder="Reason for suspending account (e.g., suspicious QR abuse)..."
                    className="flex-1 min-w-[200px]"
                  />
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={busyId === c.id}
                    onClick={() =>
                      updateCustomerStatus(
                        c.id,
                        "suspend",
                        reasonDraft[c.id] ?? ""
                      )
                    }
                  >
                    Confirm Suspend
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setPromptId(null)}
                  >
                    Cancel
                  </Button>
                </div>
              )}
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
