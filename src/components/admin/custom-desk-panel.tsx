"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Activity,
  Building2,
  CheckCircle2,
  Mail,
  NotebookPen,
  Phone,
  Plus,
  Rocket,
  Save,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  AnimatedTabBar,
  DragDropSortableList,
  MorphIcon,
} from "@/components/ui/motion-primitives";
import type { SupervisorReport } from "@/lib/ai/supervisor";
import {
  CUSTOM_MODULE_OPTIONS,
  CUSTOM_REQUEST_STATUSES,
  type CustomBusinessRequest,
  type CustomRequestStatus,
} from "@/lib/custom-requests/store";

interface BusinessOption {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  approval_status: string;
  enabled_modules?: Record<string, boolean> | null;
}

interface CategoryOption {
  id: string;
  slug: string;
  name: string;
}

export function CustomDeskPanel({
  initialRequests,
  businesses,
  categories,
  supervisor,
}: {
  initialRequests: CustomBusinessRequest[];
  businesses: BusinessOption[];
  categories: CategoryOption[];
  supervisor: SupervisorReport;
}) {
  const [requests, setRequests] =
    useState<CustomBusinessRequest[]>(initialRequests);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialRequests[0]?.id ?? null
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | CustomRequestStatus>(
    "all"
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Add New Client Project modal/drawer state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newOwner, setNewOwner] = useState("");
  const [newBiz, setNewBiz] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newCity, setNewCity] = useState("");
  const [newCat, setNewCat] = useState(categories[0]?.slug ?? "custom");
  const [newMsg, setNewMsg] = useState("");

  // Selected request editable draft state
  const selected = requests.find((r) => r.id === selectedId) ?? null;
  const [newStepTitle, setNewStepTitle] = useState("");

  function updateLocalSelected(patch: Partial<CustomBusinessRequest>) {
    if (!selected) return;
    setRequests((prev) =>
      prev.map((r) => (r.id === selected.id ? { ...r, ...patch } : r))
    );
  }

  async function saveSelected(
    action: "update" | "create_business" | "apply_modules" = "update"
  ) {
    if (!selected) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/custom-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selected.id,
          action,
          status: selected.status,
          adminReply: selected.adminReply,
          adminNotes: selected.adminNotes,
          businessDossier: selected.businessDossier,
          linkedBusinessId: selected.linkedBusinessId,
          requestedModules: selected.requestedModules,
          implementationChecklist: selected.implementationChecklist,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to save client workspace.");
        return;
      }
      if (json.request) {
        setRequests((prev) =>
          prev.map((r) => (r.id === json.request.id ? json.request : r))
        );
      }
      setNotice(
        action === "create_business"
          ? "Custom Shop initialized and linked for this client!"
          : action === "apply_modules"
            ? "Custom dashboard modules enabled on linked business!"
            : "Saved business details, private notes & client reply."
      );
    } catch {
      setError("Network error saving client desk changes.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddClientProject(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/custom-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerName: newOwner,
          businessName: newBiz,
          phone: newPhone,
          city: newCity,
          businessCategory: newCat,
          branchesNeeded: 1,
          staffNeeded: 5,
          requestedModules: ["inventory", "pos", "loyalty"],
          message: newMsg,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to log client project.");
        return;
      }
      if (json.request) {
        setRequests((prev) => [json.request, ...prev]);
        setSelectedId(json.request.id);
      }
      setNewOwner("");
      setNewBiz("");
      setNewPhone("");
      setNewCity("");
      setNewMsg("");
      setShowAddForm(false);
      setNotice("New client project added to Custom Client Desk.");
    } catch {
      setError("Network error adding client project.");
    } finally {
      setBusy(false);
    }
  }

  const filtered = requests.filter((r) => {
    if (statusFilter !== "all" && r.status !== statusFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      r.businessName.toLowerCase().includes(q) ||
      r.ownerName.toLowerCase().includes(q) ||
      r.phone.toLowerCase().includes(q) ||
      r.city.toLowerCase().includes(q)
    );
  });

  function toggleModule(modKey: string) {
    if (!selected) return;
    const next = selected.requestedModules.includes(modKey)
      ? selected.requestedModules.filter((k) => k !== modKey)
      : [...selected.requestedModules, modKey];
    updateLocalSelected({ requestedModules: next });
  }

  function addChecklistStep() {
    if (!selected || !newStepTitle.trim()) return;
    const next = [
      ...selected.implementationChecklist,
      {
        id: `step-${crypto.randomUUID().slice(0, 8)}`,
        title: newStepTitle.trim(),
        done: false,
      },
    ];
    updateLocalSelected({ implementationChecklist: next });
    setNewStepTitle("");
  }

  return (
    <div className="space-y-5 text-xs">
      {/* Supervisor & AI Status Strip */}
      <Card className="border-pink-500/35">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="flex items-center gap-2.5">
            <Activity className="h-5 w-5 text-pink-400" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-white">
                  App Supervisor: {supervisor.aiEngineLabel}
                </span>
                <Badge
                  variant={
                    supervisor.overallStatus === "healthy" ? "success" : "warning"
                  }
                >
                  {supervisor.overallStatus.toUpperCase()}
                </Badge>
              </div>
              <p className="text-[11px] text-[#cbb8e6]">
                {requests.filter((r) => r.status === "new").length} new request(s) ·{" "}
                {requests.filter((r) => r.status === "implementing").length} currently building ·{" "}
                {requests.filter((r) => r.status === "live").length} live custom clients
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setShowAddForm((v) => !v)}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Client Project
            </Button>
            <Link href="/admin/assistant">
              <Button type="button" size="sm">
                <Sparkles className="h-3.5 w-3.5" />
                Open AI Supervisor
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>

      {error && (
        <p className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-rose-200">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-emerald-200">
          {notice}
        </p>
      )}

      {showAddForm && (
        <Card className="border-pink-500/35">
          <CardHeader>
            <h3 className="text-sm font-semibold text-white">
              Log Client Inquiry / Custom Build Manually
            </h3>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddClientProject} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <Input
                  placeholder="Client / Owner Name"
                  value={newOwner}
                  onChange={(e) => setNewOwner(e.target.value)}
                  required
                />
                <Input
                  placeholder="Business / Shop Name"
                  value={newBiz}
                  onChange={(e) => setNewBiz(e.target.value)}
                  required
                />
                <Input
                  type="tel"
                  placeholder="10-digit Mobile"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  required
                />
                <Input
                  placeholder="City"
                  value={newCity}
                  onChange={(e) => setNewCity(e.target.value)}
                  required
                />
                <select
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value)}
                  className="h-10 rounded-lg border border-pink-500/25 bg-[#120420] px-3 text-xs text-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                  <option value="custom">Custom Industry</option>
                </select>
                <Input
                  placeholder="Requirements summary"
                  value={newMsg}
                  onChange={(e) => setNewMsg(e.target.value)}
                  required
                />
              </div>
              <div className="flex gap-2">
                <Button type="submit" size="sm" disabled={busy}>
                  Save Client Project
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowAddForm(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Main Split Workspace: Left Client Queue, Right Business Dossier & Implementation */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Queue Column */}
        <Card className="lg:col-span-4">
          <CardHeader className="space-y-3">
            <h3 className="text-sm font-bold text-white">
              Custom Client Queue ({filtered.length})
            </h3>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#a992ca]" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search shop, owner, phone..."
                className="h-8 pl-8 text-xs"
              />
            </div>
            <AnimatedTabBar
              activeTab={statusFilter}
              onChange={(next) => setStatusFilter(next)}
              tabs={(["all", ...CUSTOM_REQUEST_STATUSES] as const).map((st) => ({
                id: st,
                label: st.replace("_", " ").toUpperCase(),
              }))}
              className="w-full"
            />
          </CardHeader>
          <CardContent className="space-y-2 max-h-[620px] overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="rounded-xl border border-dashed border-pink-500/25 p-4 text-center text-[#cbb8e6]">
                No custom business inquiries yet. Business owners can reach you from Business Portal → Custom Business, or click Add Client Project above.
              </p>
            ) : (
              filtered.map((item) => {
                const active = item.id === selectedId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(item.id);
                      setNotice(null);
                      setError(null);
                    }}
                    className={`w-full rounded-xl border p-3 text-left transition cursor-pointer ${
                      active
                        ? "border-pink-500 bg-pink-500/20"
                        : "border-white/10 bg-[#120420] hover:border-pink-500/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">
                        {item.businessName}
                      </span>
                      <Badge
                        variant={
                          item.status === "live"
                            ? "success"
                            : item.status === "implementing"
                              ? "info"
                              : "warning"
                        }
                      >
                        {item.status.replace("_", " ")}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[11px] text-[#cbb8e6]">
                      {item.ownerName} · {item.city} · {item.phone}
                    </p>
                    <p className="mt-1 line-clamp-2 text-[11px] text-[#9c84be]">
                      {item.message}
                    </p>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Client Dossier & Implementation Workspace */}
        <Card className="lg:col-span-8">
          {!selected ? (
            <CardContent className="p-8 text-center text-[#cbb8e6]">
              Select a custom business inquiry on the left to inspect requirements, record notes, build modules, and deploy their workspace.
            </CardContent>
          ) : (
            <>
              <CardHeader className="flex flex-wrap items-start justify-between gap-3 border-b border-pink-500/20 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-white">
                      {selected.businessName}
                    </h3>
                    <Badge variant="info">{selected.businessCategory}</Badge>
                    {selected.linkedBusinessName && (
                      <Badge variant="success">
                        Linked: {selected.linkedBusinessName}
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#cbb8e6]">
                    Owner: <strong className="text-white">{selected.ownerName}</strong> ·{" "}
                    {selected.city} · Branches: {selected.branchesNeeded} · Staff:{" "}
                    {selected.staffNeeded}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <a
                      href={`tel:${selected.phone}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-white hover:bg-white/15"
                    >
                      <Phone className="h-3 w-3 text-emerald-400" />
                      {selected.phone}
                    </a>
                    {selected.email && (
                      <a
                        href={`mailto:${selected.email}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-white hover:bg-white/15"
                      >
                        <Mail className="h-3 w-3 text-pink-300" />
                        {selected.email}
                      </a>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selected.status}
                    onChange={(e) =>
                      updateLocalSelected({
                        status: e.target.value as CustomRequestStatus,
                      })
                    }
                    className="h-9 rounded-lg border border-pink-500/35 bg-[#120420] px-2.5 text-xs font-semibold text-white"
                  >
                    {CUSTOM_REQUEST_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        Status: {st.replace("_", " ").toUpperCase()}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() => void saveSelected("update")}
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save Workspace
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="space-y-4 pt-4">
                <div className="rounded-xl border border-white/10 bg-[#120420] p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-pink-300">
                    Client&apos;s Original Message
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-white">
                    {selected.message}
                  </p>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1 flex items-center gap-1.5 font-semibold text-white">
                      <Building2 className="h-3.5 w-3.5 text-pink-400" />
                      Business Details &amp; Scope Dossier
                    </label>
                    <textarea
                      rows={4}
                      value={selected.businessDossier}
                      onChange={(e) =>
                        updateLocalSelected({ businessDossier: e.target.value })
                      }
                      placeholder="Write structured details of their business, workflow, billing rates, tax/GST, branch structure..."
                      className="w-full rounded-xl border border-pink-500/25 bg-[#120420] p-3 text-xs text-white focus:border-pink-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 flex items-center gap-1.5 font-semibold text-white">
                      <NotebookPen className="h-3.5 w-3.5 text-amber-400" />
                      Private Super Admin Notes (Internal Only)
                    </label>
                    <textarea
                      rows={4}
                      value={selected.adminNotes}
                      onChange={(e) =>
                        updateLocalSelected({ adminNotes: e.target.value })
                      }
                      placeholder="Pricing agreed, technical notes, database tweaks, follow-up dates..."
                      className="w-full rounded-xl border border-pink-500/25 bg-[#120420] p-3 text-xs text-white focus:border-pink-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-emerald-300">
                    Reply / Progress Update (Visible to Business Owner in Business Portal)
                  </label>
                  <Input
                    value={selected.adminReply}
                    onChange={(e) =>
                      updateLocalSelected({ adminReply: e.target.value })
                    }
                    placeholder="Write an update the client can see inside Business Portal → Custom Business..."
                  />
                </div>

                {/* Custom Modules + Link Shop / Initialize Workspace */}
                <div className="space-y-3 rounded-xl border border-pink-500/25 bg-[#120420] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-white">
                      Custom Modules &amp; Live Shop Provisioning
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {!selected.linkedBusinessId && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={busy}
                          onClick={() => void saveSelected("create_business")}
                        >
                          <Rocket className="h-3.5 w-3.5" />
                          Create &amp; Approve Shop for Client
                        </Button>
                      )}
                      {selected.linkedBusinessId && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={busy}
                            onClick={() => void saveSelected("apply_modules")}
                          >
                            Apply Selected Modules to Shop
                          </Button>
                          <Link href={`/admin/businesses/${selected.linkedBusinessId}`}>
                            <Button type="button" size="sm" variant="outline">
                              Inspect Shop Details
                            </Button>
                          </Link>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-[#cbb8e6]">
                        Link to Existing Registered Business
                      </label>
                      <select
                        value={selected.linkedBusinessId ?? ""}
                        onChange={(e) =>
                          updateLocalSelected({
                            linkedBusinessId: e.target.value || null,
                          })
                        }
                        className="h-9 w-full rounded-lg border border-pink-500/25 bg-[#1c0834] px-2.5 text-xs text-white"
                      >
                        <option value="">Not linked yet</option>
                        {businesses.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name} ({b.city ?? "Local"} · {b.slug})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {CUSTOM_MODULE_OPTIONS.map((mod) => {
                      const active = selected.requestedModules.includes(mod.key);
                      return (
                        <button
                          key={mod.key}
                          type="button"
                          onClick={() => toggleModule(mod.key)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                            active
                              ? "border-pink-400 bg-pink-500/25 text-white"
                              : "border-white/15 bg-white/5 text-[#cbb8e6]"
                          }`}
                        >
                          {active ? "✓ " : ""}
                          {mod.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Implementation Checklist (10. Animated Sorting + 11. Drag and Drop + 07. MorphIcon) */}
                <div className="space-y-2 rounded-xl border border-white/10 bg-[#120420] p-3.5">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-white">
                      Implementation Task Checklist (Drag to Reorder)
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        updateLocalSelected({
                          implementationChecklist: [
                            ...selected.implementationChecklist,
                          ].sort((a, b) => Number(a.done) - Number(b.done)),
                        })
                      }
                      className="text-[11px] font-semibold text-pink-300 hover:text-pink-200 cursor-pointer"
                    >
                      Sort Pending First
                    </button>
                  </div>
                  <DragDropSortableList
                    items={selected.implementationChecklist}
                    onReorder={(nextItems) =>
                      updateLocalSelected({ implementationChecklist: nextItems })
                    }
                    renderItem={(step) => (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateLocalSelected({
                              implementationChecklist:
                                selected.implementationChecklist.map((s) =>
                                  s.id === step.id ? { ...s, done: !s.done } : s
                                ),
                            })
                          }
                          className="flex items-center gap-2 text-left cursor-pointer"
                        >
                          <MorphIcon
                            morphed={step.done}
                            idleIcon={
                              <span className="h-3.5 w-3.5 rounded-full border border-slate-400" />
                            }
                            activeIcon={
                              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            }
                          />
                          <span
                            className={
                              step.done ? "line-through text-slate-400" : "text-white"
                            }
                          >
                            {step.title}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateLocalSelected({
                              implementationChecklist:
                                selected.implementationChecklist.filter(
                                  (s) => s.id !== step.id
                                ),
                            })
                          }
                          className="text-slate-400 hover:text-rose-400 cursor-pointer"
                          title="Remove step"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  />
                  <div className="flex gap-2 pt-1">
                    <Input
                      value={newStepTitle}
                      onChange={(e) => setNewStepTitle(e.target.value)}
                      placeholder="Add implementation task (e.g. Upload shop logo, enable GST)..."
                      className="h-8 flex-1 text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={addChecklistStep}
                    >
                      Add Step
                    </Button>
                  </div>
                </div>
              </CardContent>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
