"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Ban,
  Download,
  Eye,
  RotateCcw,
  Search,
  XCircle,
  AlertCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export interface AdminBusinessRow {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  address?: string | null;
  phone_e164: string;
  email: string | null;
  branch_count: number;
  approval_status: "pending" | "approved" | "rejected" | "suspended";
  pilot_mode: boolean;
  created_at: string;
  category_slug: string | null;
  category_name: string;
  owner_name: string;
  owner_email: string | null;
  owner_phone?: string | null;
  staff_count?: number;
  customers_count?: number;
  sales_count?: number;
  gmv_total?: number;
  plan_label?: string;
}

const STATUS_BADGE: Record<
  AdminBusinessRow["approval_status"],
  "warning" | "success" | "danger" | "default"
> = {
  pending: "warning",
  approved: "success",
  rejected: "danger",
  suspended: "danger",
};

export function BusinessApprovalsPanel({
  initialBusinesses,
}: {
  initialBusinesses: AdminBusinessRow[];
}) {
  const router = useRouter();
  const [businesses, setBusinesses] =
    useState<AdminBusinessRow[]>(initialBusinesses);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reasonDrafts, setReasonDrafts] = useState<Record<string, string>>({});
  const [activePromptId, setActivePromptId] = useState<{
    id: string;
    action: "reject" | "suspend";
  } | null>(null);
  const [inspectData, setInspectData] = useState<{
    businessId: string;
    businessName: string;
    productsCount: number;
    salesCount: number;
    gmvProcessed: number;
    customerLinksCount: number;
    loyaltyCardsCount: number;
    recentAuditLogs: Array<{ id: string; action: string; created_at: string }>;
  } | null>(null);
  const [inspectLoadingId, setInspectLoadingId] = useState<string | null>(null);

  const categoryOptions = Array.from(
    new Map(
      businesses
        .filter((b) => b.category_slug)
        .map((b) => [b.category_slug as string, b.category_name])
    ).entries()
  );

  const filtered = businesses.filter((b) => {
    if (statusFilter !== "all" && b.approval_status !== statusFilter) {
      return false;
    }
    if (categoryFilter !== "all" && b.category_slug !== categoryFilter) {
      return false;
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        b.name.toLowerCase().includes(q) ||
        (b.city ?? "").toLowerCase().includes(q) ||
        b.owner_name.toLowerCase().includes(q)
      );
    }
    return true;
  });

  async function applyDecision(
    businessId: string,
    action: "approve" | "reject" | "suspend" | "reactivate",
    reason = ""
  ) {
    setError(null);
    setBusyId(businessId);
    try {
      const res = await fetch(`/api/admin/businesses/${businessId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason }),
      });
      const payload = (await res.json()) as {
        error?: string;
        business?: { id: string; approval_status: AdminBusinessRow["approval_status"] };
      };
      if (!res.ok || !payload.business) {
        setError(payload.error ?? "Failed to update business status.");
        return;
      }

      setBusinesses((prev) =>
        prev.map((item) =>
          item.id === businessId
            ? { ...item, approval_status: payload.business!.approval_status }
            : item
        )
      );
      setActivePromptId(null);
      router.refresh();
    } catch {
      setError("Network error updating business status.");
    } finally {
      setBusyId(null);
    }
  }

  async function inspectBusiness(biz: AdminBusinessRow) {
    if (inspectData?.businessId === biz.id) {
      setInspectData(null);
      return;
    }
    setInspectLoadingId(biz.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/overview?businessId=${biz.id}`);
      const json = await res.json();
      if (!res.ok || !json.snapshot) {
        setError(json.error ?? "Failed to inspect business snapshot.");
        return;
      }
      setInspectData({
        businessId: biz.id,
        businessName: biz.name,
        ...json.snapshot,
      });
    } catch {
      setError("Network error inspecting business.");
    } finally {
      setInspectLoadingId(null);
    }
  }

  return (
    <Card>
      <CardHeader className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">
              Registered Businesses & Approval Queue
            </h2>
            <p className="text-sm text-slate-500">
              Approve businesses for network-wide customer discovery, or suspend
              accounts if needed.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/api/admin/export?scope=businesses"
              download
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-purple-500/35 dark:bg-[#090611] dark:text-yellow-300 dark:hover:bg-purple-500/15"
            >
              <Download className="h-3.5 w-3.5" />
              Businesses (.xlsx)
            </a>
            <a
              href="/api/admin/export?scope=staff"
              download
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-purple-500/35 dark:bg-[#090611] dark:text-emerald-300 dark:hover:bg-purple-500/15"
            >
              <Download className="h-3.5 w-3.5" />
              Staff (.xlsx)
            </a>
            <Badge variant="info">{filtered.length} shown</Badge>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search business, city, or owner..."
              className="pl-9"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending Approval</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="suspended">Suspended</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="all">All Categories</option>
            {categoryOptions.map(([slug, label]) => (
              <option key={slug} value={slug}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700">
            No businesses match the current filter.
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((biz) => {
              const isBusy = busyId === biz.id;
              const isPrompting = activePromptId?.id === biz.id;

              return (
                <div
                  key={biz.id}
                  className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold">{biz.name}</h3>
                        <Badge variant={STATUS_BADGE[biz.approval_status]}>
                          {biz.approval_status}
                        </Badge>
                        <Badge variant="default">{biz.category_name}</Badge>
                        {biz.pilot_mode && <Badge variant="info">Pilot</Badge>}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Owner: <span className="font-medium">{biz.owner_name}</span>{" "}
                        ({biz.owner_email ?? biz.owner_phone ?? biz.phone_e164}) ·
                        Biz Mobile: {biz.phone_e164} · City:{" "}
                        {biz.city ?? "Not set"}
                        {biz.address ? ` (${biz.address})` : ""} · Branches:{" "}
                        {biz.branch_count}
                      </p>
                      <div className="flex flex-wrap gap-3 pt-1 text-[11px] text-[#c9b8df]">
                        <span>
                          Staff: <strong>{biz.staff_count ?? 0}</strong>
                        </span>
                        <span>
                          CRM Customers: <strong>{biz.customers_count ?? 0}</strong>
                        </span>
                        <span>
                          Bills: <strong>{biz.sales_count ?? 0}</strong>
                        </span>
                        <span>
                          Sales GMV:{" "}
                          <strong>
                            ₹{Number(biz.gmv_total ?? 0).toLocaleString("en-IN")}
                          </strong>
                        </span>
                        {biz.plan_label && (
                          <span>
                            Plan: <strong>{biz.plan_label}</strong>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={inspectLoadingId === biz.id}
                        onClick={() => inspectBusiness(biz)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {inspectData?.businessId === biz.id
                          ? "Hide Snapshot"
                          : "Inspect"}
                      </Button>
                      <Link
                        href={`/admin/businesses/${biz.id}`}
                        className="inline-flex h-8 items-center rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200"
                      >
                        Full Details
                      </Link>

                      {biz.approval_status === "pending" && (
                        <>
                          <Button
                            size="sm"
                            disabled={isBusy}
                            onClick={() => applyDecision(biz.id, "approve")}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() =>
                              setActivePromptId({ id: biz.id, action: "reject" })
                            }
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </Button>
                        </>
                      )}

                      {biz.approval_status === "approved" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() =>
                            setActivePromptId({ id: biz.id, action: "suspend" })
                          }
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Suspend
                        </Button>
                      )}

                      {(biz.approval_status === "rejected" ||
                        biz.approval_status === "suspended") && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isBusy}
                          onClick={() => applyDecision(biz.id, "reactivate")}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reactivate
                        </Button>
                      )}
                    </div>
                  </div>

                  {inspectData?.businessId === biz.id && (
                    <div className="mt-3 space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 text-xs dark:border-indigo-900/50 dark:bg-indigo-950/20">
                      <p className="font-semibold text-indigo-900 dark:text-indigo-200">
                        Live Operational Snapshot — {inspectData.businessName}
                      </p>
                      <div className="grid gap-2 sm:grid-cols-5">
                        <div>
                          <span className="text-slate-500">Products</span>
                          <p className="font-bold">{inspectData.productsCount}</p>
                        </div>
                        <div>
                          <span className="text-slate-500">Sales Bills</span>
                          <p className="font-bold">{inspectData.salesCount}</p>
                        </div>
                        <div>
                          <span className="text-slate-500">Business GMV</span>
                          <p className="font-bold">
                            ₹{inspectData.gmvProcessed.toLocaleString("en-IN")}
                          </p>
                        </div>
                        <div>
                          <span className="text-slate-500">CRM Customers</span>
                          <p className="font-bold">{inspectData.customerLinksCount}</p>
                        </div>
                        <div>
                          <span className="text-slate-500">Loyalty Cards</span>
                          <p className="font-bold">{inspectData.loyaltyCardsCount}</p>
                        </div>
                      </div>
                      {inspectData.recentAuditLogs.length > 0 && (
                        <p className="text-[11px] text-slate-500">
                          Latest audit:{" "}
                          {inspectData.recentAuditLogs
                            .slice(0, 3)
                            .map((a) => a.action)
                            .join(", ")}
                        </p>
                      )}
                    </div>
                  )}

                  {isPrompting && activePromptId && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-3 dark:bg-slate-900">
                      <Input
                        value={reasonDrafts[biz.id] ?? ""}
                        onChange={(e) =>
                          setReasonDrafts((prev) => ({
                            ...prev,
                            [biz.id]: e.target.value,
                          }))
                        }
                        placeholder={`Enter reason to ${activePromptId.action} ${biz.name}...`}
                        className="flex-1 min-w-[200px]"
                      />
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={isBusy}
                        onClick={() =>
                          applyDecision(
                            biz.id,
                            activePromptId.action,
                            reasonDrafts[biz.id] ?? ""
                          )
                        }
                      >
                        Confirm {activePromptId.action}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setActivePromptId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
