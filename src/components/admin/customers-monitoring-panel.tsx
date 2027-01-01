"use client";

import { useEffect, useState } from "react";
import { Ban, Download, Eye, RotateCcw, Search, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface AdminCustomerRow {
  id: string;
  account_type?: "registered" | "shop_crm";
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
  const [inspectId, setInspectId] = useState<string | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectDetail, setInspectDetail] = useState<{
    shops: Array<{
      id: string;
      businessName: string;
      totalVisits: number;
      totalSpent: number;
    }>;
    orders: Array<{
      id: string;
      billNumber: string;
      businessName: string;
      totalAmount: number;
      paymentMethod: string;
      paymentStatus: string;
      soldAt: string;
    }>;
    loyaltyCards: Array<{
      id: string;
      cardCode: string;
      businessName: string;
      currentVisits: number;
      pointsBalance: number;
    }>;
  } | null>(null);

  async function inspectCustomer(customerId: string) {
    if (inspectId === customerId) {
      setInspectId(null);
      setInspectDetail(null);
      return;
    }
    setInspectLoading(true);
    setInspectId(customerId);
    try {
      const res = await fetch(
        `/api/admin/customers?customerId=${encodeURIComponent(customerId)}`
      );
      const json = await res.json();
      if (res.ok) {
        setInspectDetail({
          shops: json.shops ?? [],
          orders: json.orders ?? [],
          loyaltyCards: json.loyaltyCards ?? [],
        });
      } else {
        setError(json.error ?? "Failed to inspect customer.");
      }
    } finally {
      setInspectLoading(false);
    }
  }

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
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/api/admin/export?scope=customers"
              download
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-purple-500/35 dark:bg-[#090611] dark:text-yellow-300 dark:hover:bg-purple-500/15"
            >
              <Download className="h-3.5 w-3.5" />
              Download Customers Excel (.xlsx)
            </a>
            <Badge variant="info">{filtered.length} shown</Badge>
          </div>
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
                    <Badge
                      variant={
                        c.account_type === "shop_crm" ? "info" : "default"
                      }
                    >
                      {c.account_type === "shop_crm"
                        ? "Shop Walk-in CRM"
                        : "Registered App User"}
                    </Badge>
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

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={inspectLoading && inspectId === c.id}
                    onClick={() => inspectCustomer(c.id)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {inspectId === c.id
                      ? "Hide Orders"
                      : "Orders & Payments"}
                  </Button>
                  {c.account_type !== "shop_crm" &&
                    (c.is_active ? (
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
                    ))}
                </div>
              </div>

              {inspectId === c.id && (
                <div className="mt-3 space-y-3 rounded-lg border border-indigo-200 bg-indigo-50/40 p-3 dark:border-indigo-900 dark:bg-indigo-950/20">
                  {inspectLoading || !inspectDetail ? (
                    <p className="text-xs text-slate-500">
                      Loading customer orders, payments &amp; loyalty cards...
                    </p>
                  ) : (
                    <>
                      <div className="grid gap-3 md:grid-cols-2">
                        <div>
                          <p className="font-semibold text-indigo-900 dark:text-indigo-200">
                            Connected Shops ({inspectDetail.shops.length})
                          </p>
                          {inspectDetail.shops.length === 0 ? (
                            <p className="text-slate-500">No linked shops.</p>
                          ) : (
                            <ul className="mt-1 space-y-1">
                              {inspectDetail.shops.map((s) => (
                                <li key={s.id}>
                                  {s.businessName}: {s.totalVisits} visits · ₹
                                  {s.totalSpent.toLocaleString("en-IN")}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <div>
                          <p className="font-semibold text-indigo-900 dark:text-indigo-200">
                            Loyalty Cards ({inspectDetail.loyaltyCards.length})
                          </p>
                          {inspectDetail.loyaltyCards.length === 0 ? (
                            <p className="text-slate-500">No loyalty cards.</p>
                          ) : (
                            <ul className="mt-1 space-y-1">
                              {inspectDetail.loyaltyCards.map((card) => (
                                <li key={card.id}>
                                  {card.businessName} (<code>{card.cardCode}</code>):{" "}
                                  {card.currentVisits} visits · {card.pointsBalance} pts
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                      <div>
                        <p className="font-semibold text-indigo-900 dark:text-indigo-200">
                          Orders &amp; Payments ({inspectDetail.orders.length})
                        </p>
                        {inspectDetail.orders.length === 0 ? (
                          <p className="text-slate-500">No orders matched phone number.</p>
                        ) : (
                          <div className="mt-1 space-y-1">
                            {inspectDetail.orders.slice(0, 10).map((o) => (
                              <div
                                key={o.id}
                                className="flex flex-wrap justify-between rounded border border-indigo-100 bg-white px-2 py-1 dark:border-indigo-900/50 dark:bg-slate-900"
                              >
                                <span>
                                  <strong>{o.billNumber}</strong> · {o.businessName} (
                                  {new Date(o.soldAt).toLocaleDateString("en-IN")})
                                </span>
                                <span className="font-semibold">
                                  ₹{o.totalAmount.toLocaleString("en-IN")} ·{" "}
                                  {o.paymentMethod.toUpperCase()} ({o.paymentStatus})
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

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
