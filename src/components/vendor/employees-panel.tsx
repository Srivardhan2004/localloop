"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  PauseCircle,
  RotateCcw,
  Trash2,
  UserPlus,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { EmployeePermissions } from "@/lib/auth/roles";
import type { OwnerPlanQuotaSummary } from "@/lib/billing/subscriptions";
import type { BranchItem } from "@/components/vendor/business-settings-panel";

export interface EmployeeListItem {
  id: string;
  user_id: string;
  branch_id: string | null;
  branch_name: string;
  role_title: string;
  status: "invited" | "active" | "disabled";
  permissions: EmployeePermissions & {
    __blocked?: boolean;
    __blockReason?: string;
  };
  full_name: string;
  email: string | null;
  phone_e164: string | null;
}

const PERMISSION_LABELS: Array<{
  key: keyof EmployeePermissions;
  label: string;
}> = [
  { key: "can_bill", label: "Create sales & bills" },
  { key: "can_scan_qr", label: "Scan customer loyalty QR" },
  { key: "can_register_customers", label: "Register & lookup customers" },
  { key: "can_manage_appointments", label: "Manage appointments / washes" },
  { key: "can_manage_inventory", label: "Update stock & inventory" },
  { key: "can_view_cost_price", label: "View purchase cost & profit" },
  { key: "can_view_reports", label: "View revenue reports" },
];

const DEFAULT_PERMISSIONS: EmployeePermissions = {
  can_bill: true,
  can_scan_qr: true,
  can_register_customers: true,
  can_manage_appointments: false,
  can_manage_inventory: false,
  can_view_cost_price: false,
  can_view_reports: false,
};

export function EmployeesPanel({
  businessIdCode,
  businessUuid,
  initialEmployees,
  branches,
  planQuota: initialPlanQuota,
  isSuperAdmin = false,
}: {
  businessIdCode?: string;
  businessUuid?: string;
  initialEmployees: EmployeeListItem[];
  branches: BranchItem[];
  planQuota?: OwnerPlanQuotaSummary;
  isSuperAdmin?: boolean;
}) {
  const router = useRouter();
  const [employees, setEmployees] =
    useState<EmployeeListItem[]>(initialEmployees);
  const [planQuota, setPlanQuota] = useState<OwnerPlanQuotaSummary | undefined>(
    initialPlanQuota
  );
  const [copiedId, setCopiedId] = useState(false);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [roleTitle, setRoleTitle] = useState("Cashier");
  const [branchId, setBranchId] = useState<string>(branches[0]?.id ?? "");
  const [permissions, setPermissions] =
    useState<EmployeePermissions>(DEFAULT_PERMISSIONS);

  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [roleDrafts, setRoleDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function refreshEmployees() {
    const res = await fetch("/api/vendor/employees");
    if (res.ok) {
      const data = (await res.json()) as {
        employees?: EmployeeListItem[];
        quota?: OwnerPlanQuotaSummary;
      };
      if (data.employees) setEmployees(data.employees);
      if (data.quota) setPlanQuota(data.quota);
    }
  }

  async function handleAddEmployee(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/vendor/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          phone,
          email,
          password,
          roleTitle,
          branchId: branchId || null,
          permissions,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        reallocated?: boolean;
      };
      if (!res.ok) {
        setError(data.error ?? "Failed to add employee.");
        return;
      }

      setFullName("");
      setPhone("");
      setEmail("");
      setPassword("");
      setMessage(
        data.reallocated
          ? "Existing user allocated & activated in your staff roster."
          : "Staff member added with configured branch & permissions."
      );
      await refreshEmployees();
      router.refresh();
    } catch {
      setError("Network error adding employee.");
    } finally {
      setSubmitting(false);
    }
  }

  async function patchEmployee(
    emp: EmployeeListItem,
    payload: Record<string, unknown>,
    successMsg?: string
  ) {
    setBusyId(emp.id);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/vendor/employees/${emp.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = (await res.json()) as {
        error?: string;
        employee?: Partial<EmployeeListItem>;
      };
      if (!res.ok) {
        setError(d.error ?? "Failed to update staff member.");
        return;
      }
      if (d.employee) {
        setEmployees((prev) =>
          prev.map((item) =>
            item.id === emp.id ? { ...item, ...d.employee } : item
          )
        );
      }
      if (successMsg) setMessage(successMsg);
      await refreshEmployees();
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function togglePermission(
    emp: EmployeeListItem,
    permKey: keyof EmployeePermissions
  ) {
    const updatedPermissions: EmployeePermissions = {
      can_bill: Boolean(emp.permissions?.can_bill),
      can_scan_qr: Boolean(emp.permissions?.can_scan_qr),
      can_register_customers: Boolean(emp.permissions?.can_register_customers),
      can_manage_appointments: Boolean(emp.permissions?.can_manage_appointments),
      can_manage_inventory: Boolean(emp.permissions?.can_manage_inventory),
      can_view_cost_price: Boolean(emp.permissions?.can_view_cost_price),
      can_view_reports: Boolean(emp.permissions?.can_view_reports),
      [permKey]: !emp.permissions?.[permKey],
    };
    await patchEmployee(emp, { permissions: updatedPermissions });
  }

  async function handleDeleteEmployee(emp: EmployeeListItem) {
    setBusyId(emp.id);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/vendor/employees/${emp.id}`, {
        method: "DELETE",
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(d.error ?? "Could not delete staff member.");
        return;
      }
      setConfirmDeleteId(null);
      setEmployees((prev) => prev.filter((item) => item.id !== emp.id));
      setMessage(`${emp.full_name} permanently removed from staff roster.`);
      await refreshEmployees();
      router.refresh();
    } catch {
      setError("Network error deleting staff member.");
    } finally {
      setBusyId(null);
    }
  }

  const pendingStaff = employees.filter((e) => e.status === "invited");

  return (
    <div className="space-y-6">
      {planQuota && (
        <Card className="border-slate-200 bg-white dark:border-purple-500/30 dark:bg-[#100b1a]">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {planQuota.tierLabel}
              </p>
              <p className="text-slate-600 dark:text-[#c7b8e8]">
                Using{" "}
                <strong className="text-slate-900 dark:text-yellow-300">
                  {planQuota.totalStaffCount} /{" "}
                  {isSuperAdmin ? "∞" : planQuota.maxStaff}
                </strong>{" "}
                active staff across{" "}
                <strong className="text-slate-900 dark:text-white">
                  {planQuota.businessCount} /{" "}
                  {isSuperAdmin ? "∞" : planQuota.maxBusinesses}
                </strong>{" "}
                business(es).
              </p>
            </div>
            <Badge variant={planQuota.canAddStaff ? "success" : "warning"}>
              {isSuperAdmin
                ? "Unlimited Super Admin"
                : planQuota.canAddStaff
                  ? `${planQuota.remainingStaff} staff slot(s) left`
                  : "Staff limit reached — Upgrade in /vendor/billing"}
            </Badge>
          </CardContent>
        </Card>
      )}

      {/* Business ID Card for Staff Onboarding */}
      {businessIdCode && (
        <Card className="border-indigo-200 bg-indigo-50/50 dark:border-indigo-900 dark:bg-indigo-950/20">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
            <div>
              <p className="text-sm font-semibold text-indigo-950 dark:text-indigo-100">
                Your Business ID for Staff Login
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                Share this Business ID with staff so they can sign in from
                Business Portal → Staff:{" "}
                <code className="rounded bg-white px-2 py-0.5 font-bold text-indigo-700 dark:bg-slate-900 dark:text-indigo-300">
                  {businessIdCode}
                </code>
                {businessUuid ? (
                  <span className="ml-2 text-[11px] text-slate-400">
                    (ID: {businessUuid})
                  </span>
                ) : null}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                if (typeof navigator !== "undefined" && navigator.clipboard) {
                  navigator.clipboard.writeText(businessIdCode);
                  setCopiedId(true);
                  setTimeout(() => setCopiedId(false), 2000);
                }
              }}
            >
              {copiedId ? "Copied Business ID!" : "Copy Business ID"}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Pending Staff Approval Requests */}
      {pendingStaff.length > 0 && (
        <Card className="border-amber-300 bg-amber-50/50 dark:border-amber-900 dark:bg-amber-950/20">
          <CardHeader>
            <h2 className="font-semibold text-amber-950 dark:text-amber-200">
              Pending Staff Approval Requests ({pendingStaff.length})
            </h2>
            <p className="text-xs text-amber-800 dark:text-amber-300">
              New staff members who entered your Business ID are waiting here
              for your approval.
            </p>
          </CardHeader>
          <CardContent className="space-y-2">
            {pendingStaff.map((emp) => (
              <div
                key={emp.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white p-3 text-xs dark:border-amber-800 dark:bg-slate-900"
              >
                <div>
                  <p className="text-sm font-semibold">{emp.full_name}</p>
                  <p className="text-slate-500">
                    {emp.role_title} · {emp.phone_e164} · {emp.email}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    disabled={busyId === emp.id}
                    onClick={() =>
                      patchEmployee(
                        emp,
                        { accessAction: "activate" },
                        `${emp.full_name} approved and activated.`
                      )
                    }
                  >
                    Approve Staff
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId === emp.id}
                    onClick={() =>
                      patchEmployee(
                        emp,
                        { accessAction: "block" },
                        `${emp.full_name} blocked.`
                      )
                    }
                  >
                    Block
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busyId === emp.id}
                    onClick={() => void handleDeleteEmployee(emp)}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {/* Allocate / Add Staff Form */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Add or Allocate Staff Member</h2>
          <p className="text-xs text-slate-500">
            Create a new staff account or allocate an existing LocalLoop mobile
            user to a branch &amp; role.
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAddEmployee} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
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
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <Input
                type="password"
                placeholder="Initial password (min 8 chars)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                required
              />
              <Input
                placeholder="Role title (e.g. Cashier / Cleaner)"
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                required
              />
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium uppercase text-slate-500">
                Dashboard Permissions
              </p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {PERMISSION_LABELS.map((item) => (
                  <label
                    key={item.key}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                  >
                    <input
                      type="checkbox"
                      checked={permissions[item.key]}
                      onChange={(e) =>
                        setPermissions((prev) => ({
                          ...prev,
                          [item.key]: e.target.checked,
                        }))
                      }
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <Button type="submit" disabled={submitting}>
              <UserPlus className="h-4 w-4" />
              {submitting ? "Allocating Staff..." : "Add / Allocate Employee"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Staff Roster */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Staff Roster ({employees.length})</h2>
          <p className="text-xs text-slate-500">
            Re-allocate branches/roles, temporarily disable, block, delete, or
            toggle permissions immediately.
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          {employees.length === 0 ? (
            <p className="text-sm text-slate-500">
              No employees added yet. Use the form above to add cashiers,
              stylists, or wash technicians.
            </p>
          ) : (
            employees.map((emp) => {
              const isBlocked = Boolean(emp.permissions?.__blocked);
              const isTempDisabled = emp.status === "disabled" && !isBlocked;
              const statusLabel = isBlocked
                ? "Blocked"
                : isTempDisabled
                  ? "Temp Disabled"
                  : emp.status === "invited"
                    ? "Pending Approval"
                    : "Active";

              const roleDraft = roleDrafts[emp.id] ?? emp.role_title;

              return (
                <div
                  key={emp.id}
                  className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{emp.full_name}</span>
                        <Badge variant="default">{emp.role_title}</Badge>
                        <Badge
                          variant={
                            emp.status === "active"
                              ? "success"
                              : isTempDisabled
                                ? "warning"
                                : "danger"
                          }
                        >
                          {statusLabel}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-500">
                        {emp.email} · {emp.phone_e164} · Branch:{" "}
                        {emp.branch_name}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {emp.status === "active" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === emp.id}
                          onClick={() =>
                            patchEmployee(
                              emp,
                              { accessAction: "temp_disable" },
                              `${emp.full_name} temporarily disabled.`
                            )
                          }
                        >
                          <PauseCircle className="h-3.5 w-3.5" />
                          Temp Disable
                        </Button>
                      )}

                      {isTempDisabled && (
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={busyId === emp.id}
                          onClick={() =>
                            patchEmployee(
                              emp,
                              { accessAction: "activate" },
                              `${emp.full_name} reactivated.`
                            )
                          }
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reactivate
                        </Button>
                      )}

                      {isBlocked ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busyId === emp.id}
                          onClick={() =>
                            patchEmployee(
                              emp,
                              { accessAction: "unblock" },
                              `${emp.full_name} unblocked and activated.`
                            )
                          }
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Unblock
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === emp.id}
                          onClick={() =>
                            patchEmployee(
                              emp,
                              { accessAction: "block" },
                              `${emp.full_name} blocked from accessing this business.`
                            )
                          }
                        >
                          <Ban className="h-3.5 w-3.5 text-rose-400" />
                          Block
                        </Button>
                      )}

                      {confirmDeleteId === emp.id ? (
                        <>
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={busyId === emp.id}
                            onClick={() => void handleDeleteEmployee(emp)}
                          >
                            Confirm Delete
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            Cancel
                          </Button>
                        </>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busyId === emp.id}
                          onClick={() => setConfirmDeleteId(emp.id)}
                          aria-label="Delete staff member"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                          Delete
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Branch & Role Allocation Controls */}
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200/60 bg-slate-50/40 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/50">
                    <span className="font-medium text-slate-500">
                      Allocate Branch:
                    </span>
                    <select
                      value={emp.branch_id ?? ""}
                      disabled={busyId === emp.id}
                      onChange={(e) =>
                        void patchEmployee(
                          emp,
                          { branchId: e.target.value || null },
                          `Branch allocation updated for ${emp.full_name}.`
                        )
                      }
                      className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="">All Branches</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>

                    <span className="ml-2 font-medium text-slate-500">
                      Role:
                    </span>
                    <Input
                      value={roleDraft}
                      onChange={(e) =>
                        setRoleDrafts((prev) => ({
                          ...prev,
                          [emp.id]: e.target.value,
                        }))
                      }
                      className="h-8 w-36 text-xs"
                    />
                    {roleDraft.trim() && roleDraft.trim() !== emp.role_title && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === emp.id}
                        onClick={() =>
                          void patchEmployee(
                            emp,
                            { roleTitle: roleDraft.trim() },
                            `Role updated to ${roleDraft.trim()}.`
                          )
                        }
                      >
                        Save Role
                      </Button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {PERMISSION_LABELS.map((perm) => {
                      const active = Boolean(emp.permissions?.[perm.key]);
                      return (
                        <button
                          key={perm.key}
                          type="button"
                          disabled={busyId === emp.id}
                          onClick={() => togglePermission(emp, perm.key)}
                          className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                              : "border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900"
                          }`}
                        >
                          {active ? "✓ " : "✕ "}
                          {perm.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
