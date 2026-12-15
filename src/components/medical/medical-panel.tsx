"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Pill,
  PlusCircle,
  Search,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface MedicineBatch {
  id: string;
  batch_number: string | null;
  expiry_date: string | null;
  mrp: number;
  selling_price: number;
  qty_available: number;
  is_blocked: boolean;
  expiry_bucket: string;
}

interface MedicineRow {
  id: string;
  product_id: string;
  medicine_name: string;
  manufacturer: string;
  composition_generic: string | null;
  schedule_class: string;
  prescription_required: boolean;
  sale_restricted: boolean;
  is_recalled: boolean;
  recall_reason: string | null;
  total_qty: number;
  batches: MedicineBatch[];
}

interface MedicalPayload {
  medicines: MedicineRow[];
  summary: {
    totalMedicines: number;
    recalledCount: number;
    restrictedCount: number;
    rxRequiredCount: number;
    expiringOrExpiredCount: number;
  };
}

export function MedicalPanel() {
  const [data, setData] = useState<MedicalPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  // Add medicine form
  const [name, setName] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [compositionGeneric, setCompositionGeneric] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("2027-06-30");
  const [purchaseCost, setPurchaseCost] = useState("45");
  const [mrp, setMrp] = useState("75");
  const [sellingPrice, setSellingPrice] = useState("70");
  const [qty, setQty] = useState("20");
  const [scheduleClass, setScheduleClass] = useState("OTC");
  const [prescriptionRequired, setPrescriptionRequired] = useState(false);
  const [saleRestricted, setSaleRestricted] = useState(false);

  async function refresh() {
    try {
      const res = await fetch("/api/medical/medicines");
      const json = await res.json();
      if (!res.ok) {
        if (json.migrationMissing) setMigrationMissing(true);
        setError(json.error ?? "Failed to load pharmacy inventory.");
      } else {
        setMigrationMissing(false);
        setError(null);
        setData(json as MedicalPayload);
      }
    } catch {
      setError("Network error loading pharmacy inventory.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/medical/medicines");
        const json = await res.json();
        if (!active) return;
        if (!res.ok) {
          if (json.migrationMissing) setMigrationMissing(true);
          setError(json.error ?? "Failed to load pharmacy inventory.");
        } else {
          setMigrationMissing(false);
          setData(json as MedicalPayload);
        }
      } catch {
        if (active) setError("Network error loading pharmacy inventory.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function handleAddMedicine(e: React.FormEvent) {
    e.preventDefault();
    setBusyId("add");
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/medical/medicines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          manufacturer,
          compositionGeneric: compositionGeneric || null,
          batchNumber,
          expiryDate,
          purchaseCost: Number(purchaseCost),
          mrp: Number(mrp),
          sellingPrice: Number(sellingPrice),
          qty: Number(qty),
          scheduleClass,
          prescriptionRequired,
          saleRestricted,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to add medicine batch.");
      } else {
        setNotice(`Medicine "${name}" (Batch ${batchNumber}) added.`);
        setName("");
        setManufacturer("");
        setCompositionGeneric("");
        setBatchNumber("");
        setShowAdd(false);
        await refresh();
      }
    } catch {
      setError("Network error adding medicine.");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleRecall(med: MedicineRow) {
    setBusyId(med.id);
    setError(null);
    setNotice(null);
    const nextRecall = !med.is_recalled;
    try {
      const res = await fetch("/api/medical/medicines", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          medicineId: med.id,
          isRecalled: nextRecall,
          recallReason: nextRecall ? "Flagged recalled from Medical Console" : "",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to update recall safeguard.");
      } else {
        setNotice(
          nextRecall
            ? `${med.medicine_name} marked recalled and blocked from POS sale.`
            : `${med.medicine_name} recall cleared.`
        );
        await refresh();
      }
    } catch {
      setError("Network error updating recall status.");
    } finally {
      setBusyId(null);
    }
  }

  const filtered = (data?.medicines ?? []).filter((m) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      m.medicine_name.toLowerCase().includes(q) ||
      m.manufacturer.toLowerCase().includes(q) ||
      (m.composition_generic ?? "").toLowerCase().includes(q)
    );
  });

  if (loading && !data) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-slate-500">
          Loading pharmacy batches & compliance flags...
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
            <p className="font-semibold">Phase 11 SQL Migration Required</p>
            <p className="mt-0.5 text-xs">
              Run <code>supabase/migrations/0011_phase11_gym_medical.sql</code>{" "}
              in Supabase SQL Editor, then refresh.
            </p>
          </div>
        </div>
      )}

      {/* Compliance Guardrail Banner */}
      <Card className="border-indigo-200 bg-indigo-50/40 dark:border-indigo-900 dark:bg-indigo-950/20">
        <CardContent className="flex items-start gap-3 p-4 text-xs">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
          <div>
            <p className="text-sm font-semibold">
              Indian Pharmacy Safeguards Active (No Patient Medical Records Stored)
            </p>
            <p className="mt-0.5 text-slate-600 dark:text-slate-300">
              Expired batches, recalled medicines, and Schedule-restricted items
              are automatically blocked at POS billing. Patient clinical
              histories and prescription files are intentionally excluded for
              privacy compliance.
            </p>
          </div>
        </CardContent>
      </Card>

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

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Tracked Medicines</p>
            <p className="mt-1 text-2xl font-bold">
              {data?.summary.totalMedicines ?? 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Rx Required (Schedule H/H1/X)</p>
            <p className="mt-1 text-2xl font-bold text-indigo-600">
              {data?.summary.rxRequiredCount ?? 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Expiring / Expired Batches</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">
              {data?.summary.expiringOrExpiredCount ?? 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Recalled / Restricted</p>
            <p className="mt-1 text-2xl font-bold text-rose-600">
              {(data?.summary.recalledCount ?? 0) +
                (data?.summary.restrictedCount ?? 0)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Add Medicine & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search medicine, manufacturer, or generic salt..."
            className="pl-9"
          />
        </div>
        <Button onClick={() => setShowAdd((s) => !s)} disabled={migrationMissing}>
          <PlusCircle className="h-4 w-4" />
          {showAdd ? "Close Form" : "Add Medicine Batch"}
        </Button>
      </div>

      {showAdd && (
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Register Medicine & Batch</h2>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddMedicine} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Medicine Name *
                  </label>
                  <Input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Dolo 650mg Strip"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Manufacturer *
                  </label>
                  <Input
                    required
                    value={manufacturer}
                    onChange={(e) => setManufacturer(e.target.value)}
                    placeholder="e.g., Micro Labs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Generic Composition
                  </label>
                  <Input
                    value={compositionGeneric}
                    onChange={(e) => setCompositionGeneric(e.target.value)}
                    placeholder="e.g., Paracetamol IP 650mg"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Batch Number *
                  </label>
                  <Input
                    required
                    value={batchNumber}
                    onChange={(e) => setBatchNumber(e.target.value)}
                    placeholder="e.g., DL2609A"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Expiry Date *
                  </label>
                  <Input
                    type="date"
                    required
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Regulatory Schedule
                  </label>
                  <select
                    value={scheduleClass}
                    onChange={(e) => setScheduleClass(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="OTC">OTC (Over the Counter)</option>
                    <option value="Schedule H">Schedule H (Rx Required)</option>
                    <option value="Schedule H1">Schedule H1 (Rx + Register)</option>
                    <option value="Schedule X">Schedule X (Strict Control)</option>
                    <option value="Restricted">Restricted (Block POS Sale)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Purchase Cost (₹)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={purchaseCost}
                    onChange={(e) => setPurchaseCost(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">MRP (₹)</label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={mrp}
                    onChange={(e) => setMrp(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Selling Price (₹)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Stock Quantity (Strips/Units)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                  />
                </div>
                <label className="flex items-center gap-2 pt-5 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={prescriptionRequired}
                    onChange={(e) => setPrescriptionRequired(e.target.checked)}
                  />
                  Prescription Required
                </label>
                <label className="flex items-center gap-2 pt-5 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={saleRestricted}
                    onChange={(e) => setSaleRestricted(e.target.checked)}
                  />
                  Block / Restrict Sale
                </label>
              </div>
              <div className="flex justify-end">
                <Button type="submit" disabled={busyId === "add"}>
                  Save Medicine & Batch
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Medicines Table */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Pill className="h-4 w-4 text-indigo-600" />
            <h2 className="font-semibold">Medicine Inventory & Batch Safety</h2>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {filtered.length === 0 ? (
            <p className="text-sm text-slate-500">
              No medicines recorded yet. Add your first batch above.
            </p>
          ) : (
            filtered.map((m) => (
              <div
                key={m.id}
                className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">
                        {m.medicine_name}
                      </span>
                      <Badge variant="default">{m.schedule_class}</Badge>
                      {m.prescription_required && (
                        <Badge variant="info">Rx Required</Badge>
                      )}
                      {m.is_recalled && <Badge variant="danger">RECALLED</Badge>}
                      {m.sale_restricted && (
                        <Badge variant="danger">RESTRICTED</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-slate-500">
                      Mfg: {m.manufacturer}
                      {m.composition_generic
                        ? ` · Salt: ${m.composition_generic}`
                        : ""}{" "}
                      · Total Stock: {m.total_qty}
                    </p>
                  </div>

                  <Button
                    size="sm"
                    variant={m.is_recalled ? "secondary" : "outline"}
                    disabled={busyId === m.id}
                    onClick={() => toggleRecall(m)}
                  >
                    <Ban className="h-3.5 w-3.5" />
                    {m.is_recalled ? "Clear Recall" : "Flag Recalled"}
                  </Button>
                </div>

                {m.batches.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {m.batches.map((b) => (
                      <span
                        key={b.id}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] dark:border-slate-800 dark:bg-slate-900"
                      >
                        Batch {b.batch_number ?? "N/A"} · Exp:{" "}
                        {b.expiry_date ?? "N/A"} · Qty: {b.qty_available} · ₹
                        {b.selling_price}
                        {b.is_blocked ? " · BLOCKED" : ""}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
