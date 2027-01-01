"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Search,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { CustomerDuesCard } from "@/components/sales/customer-dues-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  SEGMENT_LABELS,
  type CustomerSegment,
} from "@/lib/crm/segmentation";

export interface CrmCustomerRow {
  id: string;
  phone_e164: string;
  full_name: string;
  email: string | null;
  birthday: string | null;
  total_visits: number;
  total_spent: number;
  last_visit_at: string | null;
  first_visit_at: string;
  preferences: Record<string, unknown>;
  marketing_consent: boolean;
  whatsapp_consent: boolean;
  sms_consent: boolean;
  email_consent: boolean;
  primarySegment: CustomerSegment;
  segments: CustomerSegment[];
  daysSinceLastVisit: number;
}

export interface CrmSummary {
  totalCustomers: number;
  returningCustomers: number;
  highValueCustomers: number;
  inactiveCustomers: number;
  optedInCustomers: number;
}

interface CustomerDetailPayload {
  customer: CrmCustomerRow;
  purchases: Array<{
    id: string;
    bill_number: string;
    total_amount: number;
    discount_amount: number;
    payment_method: string;
    payment_status: string;
    sold_at: string;
  }>;
}

const SEGMENT_VARIANT: Record<
  CustomerSegment,
  "default" | "success" | "warning" | "danger" | "info"
> = {
  new: "default",
  regular: "info",
  returning: "success",
  frequent: "success",
  high_value: "info",
  inactive: "warning",
};

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function CustomersPanel({
  initialCustomers,
  initialSummary,
  canEditDetails,
  migrationMissing = false,
}: {
  initialCustomers: CrmCustomerRow[];
  initialSummary: CrmSummary;
  canEditDetails: boolean;
  migrationMissing?: boolean;
}) {
  const router = useRouter();
  const [customers, setCustomers] =
    useState<CrmCustomerRow[]>(initialCustomers);
  const [summary, setSummary] = useState<CrmSummary>(initialSummary);

  const [search, setSearch] = useState("");
  const [segmentFilter, setSegmentFilter] = useState<string>("all");
  const [consentFilter, setConsentFilter] = useState<
    "all" | "opted_in" | "opted_out"
  >("all");

  // Register Customer state (consents always default false!)
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [birthday, setBirthday] = useState("");
  const [notes, setNotes] = useState("");
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [whatsappConsent, setWhatsappConsent] = useState(false);
  const [smsConsent, setSmsConsent] = useState(false);
  const [emailConsent, setEmailConsent] = useState(false);

  // Quick phone lookup
  const [lookupPhone, setLookupPhone] = useState("");
  const [lookupResult, setLookupResult] = useState<string | null>(null);

  // Detail Drawer
  const [detail, setDetail] = useState<CustomerDetailPayload | null>(null);
  const [editNotes, setEditNotes] = useState("");
  const [editMarketing, setEditMarketing] = useState(false);
  const [editWhatsapp, setEditWhatsapp] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function refreshList() {
    const res = await fetch("/api/crm/customers");
    if (res.ok) {
      const data = (await res.json()) as {
        customers?: CrmCustomerRow[];
        summary?: CrmSummary;
      };
      if (data.customers) setCustomers(data.customers);
      if (data.summary) setSummary(data.summary);
    }
    router.refresh();
  }

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLookupResult(null);

    const res = await fetch(
      `/api/crm/lookup?phone=${encodeURIComponent(lookupPhone)}`
    );
    const data = (await res.json()) as {
      found?: boolean;
      phoneE164?: string;
      customer?: CrmCustomerRow | null;
      error?: string;
    };

    if (!res.ok) {
      setError(data.error ?? "Lookup failed.");
      return;
    }

    if (!data.found || !data.customer) {
      setLookupResult(
        `No record for ${data.phoneE164}. You can register this customer below.`
      );
      setPhone(lookupPhone);
    } else {
      setLookupResult(
        `Found: ${data.customer.full_name} (${SEGMENT_LABELS[data.customer.primarySegment]}) · ${data.customer.total_visits} visits · Spent ${formatInr(data.customer.total_spent)}`
      );
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      const res = await fetch("/api/crm/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          phone,
          email,
          birthday: birthday || null,
          notes,
          marketingConsent,
          whatsappConsent,
          smsConsent,
          emailConsent,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to register customer.");
        return;
      }

      setFullName("");
      setPhone("");
      setEmail("");
      setBirthday("");
      setNotes("");
      setMarketingConsent(false);
      setWhatsappConsent(false);
      setSmsConsent(false);
      setEmailConsent(false);
      setMessage("Customer registered cleanly without duplicates.");
      await refreshList();
    } catch {
      setError("Network error registering customer.");
    } finally {
      setBusy(false);
    }
  }

  async function openDetail(row: CrmCustomerRow) {
    setError(null);
    const res = await fetch(`/api/crm/customers/${row.id}`);
    if (res.ok) {
      const payload = (await res.json()) as CustomerDetailPayload;
      setDetail({ ...payload, customer: row });
      setEditNotes(String(row.preferences?.notes ?? ""));
      setEditMarketing(row.marketing_consent);
      setEditWhatsapp(row.whatsapp_consent);
    }
  }

  async function handleUpdateDetail(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setBusy(true);
    setError(null);

    try {
      const res = await fetch(`/api/crm/customers/${detail.customer.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notes: editNotes,
          marketingConsent: editMarketing,
          whatsappConsent: editWhatsapp,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to update customer.");
        return;
      }
      setMessage("Customer details & consent updated.");
      setDetail(null);
      await refreshList();
    } finally {
      setBusy(false);
    }
  }

  const filtered = customers.filter((c) => {
    if (segmentFilter !== "all" && !c.segments.includes(segmentFilter as CustomerSegment)) {
      return false;
    }
    if (consentFilter === "opted_in" && !c.marketing_consent) return false;
    if (consentFilter === "opted_out" && c.marketing_consent) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        c.full_name.toLowerCase().includes(q) ||
        c.phone_e164.includes(q) ||
        (c.email ?? "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  if (migrationMissing) {
    return (
      <Card className="border-amber-200 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/30">
        <CardContent className="pt-6 pb-6 text-sm text-amber-900 dark:text-amber-200">
          Phase 6 CRM tables are not installed yet. Run{" "}
          <code>supabase/migrations/0006_phase6_customer_crm.sql</code> in your
          Supabase SQL Editor.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* CRM Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Total Customers
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{summary.totalCustomers}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Returning
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-emerald-600">
              {summary.returningCustomers}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              High-Value (₹5k+)
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-indigo-600">
              {summary.highValueCustomers}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Inactive (30d+)
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-amber-600">
              {summary.inactiveCustomers}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Promo Opt-In
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{summary.optedInCustomers}</p>
          </CardContent>
        </Card>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {/* Customer Due Amount List (Pay Later / Udhaar) */}
      <CustomerDuesCard />

      {/* Quick Mobile Lookup + Register */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Quick Mobile Lookup</h2>
            <p className="text-xs text-slate-500">
              Check visit history before creating a bill or registering
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            <form onSubmit={handleLookup} className="flex gap-2">
              <Input
                placeholder="10-digit mobile"
                value={lookupPhone}
                onChange={(e) => setLookupPhone(e.target.value)}
                required
              />
              <Button type="submit" variant="outline">
                <UserCheck className="h-4 w-4" />
                Find
              </Button>
            </form>
            {lookupResult && (
              <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700 dark:bg-slate-950 dark:text-slate-300">
                {lookupResult}
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <h2 className="font-semibold">Register Customer (With Consent)</h2>
            <p className="text-xs text-slate-500">
              Normalized phone prevents duplicates; promotional consent is never
              auto-enabled
            </p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRegister} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-4">
                <Input
                  placeholder="Full name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
                <Input
                  placeholder="10-digit mobile"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
                <Input
                  type="email"
                  placeholder="Email (optional)"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <Input
                  type="date"
                  title="Birthday (optional)"
                  value={birthday}
                  onChange={(e) => setBirthday(e.target.value)}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  placeholder="Preferences / notes (optional)"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={marketingConsent}
                      onChange={(e) => setMarketingConsent(e.target.checked)}
                    />
                    Offers Opt-In
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={whatsappConsent}
                      onChange={(e) => setWhatsappConsent(e.target.checked)}
                    />
                    WhatsApp
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={smsConsent}
                      onChange={(e) => setSmsConsent(e.target.checked)}
                    />
                    SMS
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={emailConsent}
                      onChange={(e) => setEmailConsent(e.target.checked)}
                    />
                    Email
                  </label>
                </div>
              </div>

              <Button type="submit" disabled={busy}>
                <UserPlus className="h-4 w-4" />
                {busy ? "Saving..." : "Save Customer"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Customer Detail & Purchase History Modal */}
      {detail && (
        <Card className="border-indigo-300 dark:border-indigo-800">
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold">
                {detail.customer.full_name} ({detail.customer.phone_e164})
              </h3>
              <p className="text-xs text-slate-500">
                Visits: {detail.customer.total_visits} · Total Spent:{" "}
                {formatInr(detail.customer.total_spent)}
              </p>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setDetail(null)}
            >
              Close
            </Button>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase text-slate-500">
                Purchase History at This Business
              </p>
              {detail.purchases.length === 0 ? (
                <p className="text-xs text-slate-500">No bills recorded yet.</p>
              ) : (
                <div className="space-y-1.5 text-xs">
                  {detail.purchases.map((p) => (
                    <div
                      key={p.id}
                      className="flex justify-between rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950"
                    >
                      <span>
                        {p.bill_number} ·{" "}
                        {new Date(p.sold_at).toLocaleDateString()}
                      </span>
                      <span className="font-semibold">
                        {formatInr(p.total_amount)} ({p.payment_status})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {canEditDetails && (
              <form onSubmit={handleUpdateDetail} className="space-y-3">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Update Preferences & Consent
                </p>
                <Input
                  placeholder="Customer preferences / notes"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                />
                <div className="flex gap-4 text-xs">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editMarketing}
                      onChange={(e) => setEditMarketing(e.target.checked)}
                    />
                    Marketing Opt-In
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editWhatsapp}
                      onChange={(e) => setEditWhatsapp(e.target.checked)}
                    />
                    WhatsApp Opt-In
                  </label>
                </div>
                <Button type="submit" size="sm" disabled={busy}>
                  Save Changes
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      )}

      {/* CRM Directory */}
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer by name, phone, or email..."
                className="pl-9"
              />
            </div>

            <select
              value={segmentFilter}
              onChange={(e) => setSegmentFilter(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="all">All Segments</option>
              <option value="new">New</option>
              <option value="regular">Regular (2+ visits)</option>
              <option value="returning">Returning (&lt;30d)</option>
              <option value="frequent">Frequent (5+ visits)</option>
              <option value="high_value">High-Value (₹5,000+)</option>
              <option value="inactive">Inactive (30d+)</option>
            </select>

            <select
              value={consentFilter}
              onChange={(e) =>
                setConsentFilter(e.target.value as typeof consentFilter)
              }
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="all">All Consent</option>
              <option value="opted_in">Opted-In Only</option>
              <option value="opted_out">Opted-Out Only</option>
            </select>
          </div>
        </CardHeader>

        <CardContent className="space-y-2">
          {filtered.length === 0 ? (
            <p className="text-sm text-slate-500">
              No customers match this filter yet.
            </p>
          ) : (
            filtered.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{c.full_name}</span>
                    <Badge variant={SEGMENT_VARIANT[c.primarySegment]}>
                      {SEGMENT_LABELS[c.primarySegment]}
                    </Badge>
                    <Badge variant={c.marketing_consent ? "success" : "default"}>
                      {c.marketing_consent ? "Promo Opt-In" : "No Promo"}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500">
                    {c.phone_e164} · Visits: {c.total_visits} · Spent:{" "}
                    {formatInr(c.total_spent)} ·{" "}
                    {c.last_visit_at
                      ? `Last visit ${c.daysSinceLastVisit}d ago`
                      : "Registered (no bills yet)"}
                  </p>
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openDetail(c)}
                >
                  History & Consent
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
