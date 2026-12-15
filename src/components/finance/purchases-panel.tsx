"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  FilePlus2,
  Plus,
  Trash2,
  Truck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export interface SupplierView {
  id: string;
  name: string;
  contact_person: string | null;
  phone_e164: string | null;
  gstin: string | null;
  outstanding_balance: number;
}

export interface PurchaseView {
  id: string;
  supplier_id: string;
  supplier_name: string;
  invoice_number: string;
  invoice_date: string;
  total_amount: number;
  paid_amount: number;
  payment_status: "unpaid" | "partial" | "paid";
}

export interface ProductOption {
  id: string;
  name: string;
  unit: string;
  variants: Array<{
    id: string;
    variant_name: string;
    purchase_cost: number;
    mrp: number;
    selling_price: number;
  }>;
}

interface LineDraft {
  productId: string;
  variantId: string;
  batchNumber: string;
  expiryDate: string;
  quantity: string;
  unitCost: string;
  mrp: string;
  sellingPrice: string;
}

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function PurchasesPanel({
  initialSuppliers,
  initialPurchases,
  products,
  branches,
  migrationMissing = false,
}: {
  initialSuppliers: SupplierView[];
  initialPurchases: PurchaseView[];
  products: ProductOption[];
  branches: Array<{ id: string; name: string }>;
  migrationMissing?: boolean;
}) {
  const router = useRouter();
  const [suppliers, setSuppliers] = useState<SupplierView[]>(initialSuppliers);
  const [purchases, setPurchases] = useState<PurchaseView[]>(initialPurchases);
  const [tab, setTab] = useState<"invoice" | "suppliers" | "history">(
    "invoice"
  );

  // Add Supplier state
  const [supName, setSupName] = useState("");
  const [supContact, setSupContact] = useState("");
  const [supPhone, setSupPhone] = useState("");
  const [supGstin, setSupGstin] = useState("");
  const [supAddress, setSupAddress] = useState("");

  // Supplier Payment inline drawer
  const [payTarget, setPayTarget] = useState<SupplierView | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<
    "cash" | "upi" | "bank_transfer" | "card" | "other"
  >("upi");
  const [payRef, setPayRef] = useState("");

  // New Purchase Invoice state
  const [supplierId, setSupplierId] = useState(initialSuppliers[0]?.id ?? "");
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [taxAmount, setTaxAmount] = useState("0");
  const [paidAmount, setPaidAmount] = useState("0");
  const [notes, setNotes] = useState("");

  const firstProd = products[0];
  const firstVar = firstProd?.variants[0];
  const [lines, setLines] = useState<LineDraft[]>(() =>
    firstProd && firstVar
      ? [
          {
            productId: firstProd.id,
            variantId: firstVar.id,
            batchNumber: "PUR-01",
            expiryDate: "",
            quantity: "10",
            unitCost: String(firstVar.purchase_cost || 0),
            mrp: String(firstVar.mrp || 0),
            sellingPrice: String(firstVar.selling_price || 0),
          },
        ]
      : []
  );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function refreshAll() {
    const res = await fetch("/api/vendor/purchases");
    if (res.ok) {
      const data = (await res.json()) as {
        suppliers?: SupplierView[];
        purchases?: PurchaseView[];
      };
      if (data.suppliers) {
        setSuppliers(data.suppliers);
        if (!supplierId && data.suppliers[0]) {
          setSupplierId(data.suppliers[0].id);
        }
      }
      if (data.purchases) setPurchases(data.purchases);
    }
    router.refresh();
  }

  async function handleAddSupplier(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      const res = await fetch("/api/vendor/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: supName,
          contactPerson: supContact,
          phone: supPhone,
          gstin: supGstin,
          address: supAddress,
        }),
      });
      const data = (await res.json()) as {
        supplier?: SupplierView;
        error?: string;
      };
      if (!res.ok || !data.supplier) {
        setError(data.error ?? "Failed to add supplier.");
        return;
      }

      setSupName("");
      setSupContact("");
      setSupPhone("");
      setSupGstin("");
      setSupAddress("");
      setSupplierId(data.supplier.id);
      setMessage(`Added supplier "${data.supplier.name}".`);
      await refreshAll();
    } catch {
      setError("Network error adding supplier.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payTarget) return;
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      const res = await fetch("/api/vendor/suppliers/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierId: payTarget.id,
          amount: Number(payAmount) || 0,
          paymentMethod: payMethod,
          referenceNo: payRef,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to record payment.");
        return;
      }

      setMessage(`Recorded payment of ${formatInr(Number(payAmount))} to ${payTarget.name}.`);
      setPayTarget(null);
      setPayAmount("");
      setPayRef("");
      await refreshAll();
    } catch {
      setError("Network error recording supplier payment.");
    } finally {
      setBusy(false);
    }
  }

  function addLine() {
    if (!firstProd || !firstVar) return;
    setLines((prev) => [
      ...prev,
      {
        productId: firstProd.id,
        variantId: firstVar.id,
        batchNumber: `PUR-0${prev.length + 1}`,
        expiryDate: "",
        quantity: "10",
        unitCost: String(firstVar.purchase_cost || 0),
        mrp: String(firstVar.mrp || 0),
        sellingPrice: String(firstVar.selling_price || 0),
      },
    ]);
  }

  function updateLineProduct(idx: number, productId: string) {
    const prod = products.find((p) => p.id === productId);
    const v = prod?.variants[0];
    setLines((prev) =>
      prev.map((line, i) =>
        i === idx
          ? {
              ...line,
              productId,
              variantId: v?.id ?? "",
              unitCost: String(v?.purchase_cost ?? 0),
              mrp: String(v?.mrp ?? 0),
              sellingPrice: String(v?.selling_price ?? 0),
            }
          : line
      )
    );
  }

  const subtotal = lines.reduce(
    (sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.unitCost) || 0),
    0
  );
  const grandTotal = subtotal + (Number(taxAmount) || 0);

  async function handleSaveInvoice(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      const res = await fetch("/api/vendor/purchases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierId,
          branchId: branchId || null,
          invoiceNumber,
          invoiceDate,
          taxAmount: Number(taxAmount) || 0,
          paidAmount: Number(paidAmount) || 0,
          notes,
          items: lines.map((l) => ({
            productId: l.productId,
            variantId: l.variantId,
            batchNumber: l.batchNumber,
            expiryDate: l.expiryDate || null,
            quantity: Number(l.quantity) || 0,
            unitCost: Number(l.unitCost) || 0,
            mrp: Number(l.mrp) || 0,
            sellingPrice: Number(l.sellingPrice) || 0,
          })),
        }),
      });
      const data = (await res.json()) as { error?: string; totalAmount?: number };
      if (!res.ok) {
        setError(data.error ?? "Failed to record purchase invoice.");
        return;
      }

      setInvoiceNumber("");
      setPaidAmount("0");
      setNotes("");
      setMessage(
        `Purchase invoice recorded (${formatInr(data.totalAmount ?? grandTotal)}) and inventory stock updated automatically!`
      );
      setTab("history");
      await refreshAll();
    } catch {
      setError("Network error recording purchase invoice.");
    } finally {
      setBusy(false);
    }
  }

  if (migrationMissing) {
    return (
      <Card className="border-amber-200 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/30">
        <CardContent className="pt-6 pb-6 text-sm text-amber-900 dark:text-amber-200">
          Phase 4 purchase tables are not installed yet. Run{" "}
          <code>supabase/migrations/0004_phase4_purchases_expenses.sql</code> in
          your Supabase SQL Editor.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={tab === "invoice" ? "primary" : "outline"}
          onClick={() => setTab("invoice")}
        >
          <FilePlus2 className="h-4 w-4" />
          New Purchase Invoice
        </Button>
        <Button
          size="sm"
          variant={tab === "suppliers" ? "primary" : "outline"}
          onClick={() => setTab("suppliers")}
        >
          <Truck className="h-4 w-4" />
          Suppliers ({suppliers.length})
        </Button>
        <Button
          size="sm"
          variant={tab === "history" ? "primary" : "outline"}
          onClick={() => setTab("history")}
        >
          Purchase History ({purchases.length})
        </Button>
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

      {/* TAB 1: NEW PURCHASE INVOICE */}
      {tab === "invoice" && (
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Record Supplier Purchase Invoice</h2>
            <p className="text-xs text-slate-500">
              Automatically creates stock batches, updates costs, and tracks
              supplier balance
            </p>
          </CardHeader>
          <CardContent>
            {suppliers.length === 0 || products.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
                {suppliers.length === 0
                  ? "Add at least one supplier in the Suppliers tab first."
                  : "Add at least one product in Inventory & Batches first before recording a purchase invoice."}
              </div>
            ) : (
              <form onSubmit={handleSaveInvoice} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-4">
                  <select
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                    required
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                  <Input
                    placeholder="Invoice No (e.g. INV-2026-01)"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    required
                  />
                  <Input
                    type="date"
                    value={invoiceDate}
                    onChange={(e) => setInvoiceDate(e.target.value)}
                    required
                  />
                </div>

                {/* Line Items */}
                <div className="space-y-3">
                  {lines.map((line, idx) => {
                    const selectedProd = products.find(
                      (p) => p.id === line.productId
                    );
                    return (
                      <div
                        key={idx}
                        className="grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-8 dark:border-slate-800"
                      >
                        <select
                          value={line.productId}
                          onChange={(e) =>
                            updateLineProduct(idx, e.target.value)
                          }
                          className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs sm:col-span-2 dark:border-slate-700 dark:bg-slate-950"
                        >
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={line.variantId}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, variantId: e.target.value }
                                  : item
                              )
                            )
                          }
                          className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                        >
                          {(selectedProd?.variants ?? []).map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.variant_name}
                            </option>
                          ))}
                        </select>
                        <Input
                          placeholder="Batch"
                          value={line.batchNumber}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, batchNumber: e.target.value }
                                  : item
                              )
                            )
                          }
                          className="h-9 text-xs"
                          required
                        />
                        <Input
                          type="number"
                          min="0.01"
                          step="0.01"
                          placeholder="Qty"
                          value={line.quantity}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, quantity: e.target.value }
                                  : item
                              )
                            )
                          }
                          className="h-9 text-xs"
                          required
                        />
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="Cost ₹"
                          value={line.unitCost}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, unitCost: e.target.value }
                                  : item
                              )
                            )
                          }
                          className="h-9 text-xs"
                          required
                        />
                        <Input
                          type="date"
                          title="Expiry Date"
                          value={line.expiryDate}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, expiryDate: e.target.value }
                                  : item
                              )
                            )
                          }
                          className="h-9 text-xs"
                        />
                        <div className="flex items-center justify-end gap-1">
                          {lines.length > 1 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                setLines((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={addLine}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Line Item
                  </Button>
                </div>

                <div className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-4 dark:bg-slate-900">
                  <div>
                    <p className="text-xs text-slate-500">Subtotal</p>
                    <p className="text-lg font-bold">{formatInr(subtotal)}</p>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-slate-500">Tax ₹</label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={taxAmount}
                      onChange={(e) => setTaxAmount(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-slate-500">
                      Paid Now ₹
                    </label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={paidAmount}
                      onChange={(e) => setPaidAmount(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col justify-between">
                    <p className="text-xs text-slate-500">
                      Grand Total: <strong>{formatInr(grandTotal)}</strong>
                    </p>
                    <Button type="submit" disabled={busy}>
                      {busy ? "Saving..." : "Save Invoice & Stock"}
                    </Button>
                  </div>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 2: SUPPLIERS */}
      {tab === "suppliers" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <h2 className="font-semibold">Add Supplier</h2>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleAddSupplier}
                className="grid gap-3 sm:grid-cols-5"
              >
                <Input
                  placeholder="Supplier name (e.g. ABC Traders)"
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  required
                />
                <Input
                  placeholder="Contact person"
                  value={supContact}
                  onChange={(e) => setSupContact(e.target.value)}
                />
                <Input
                  placeholder="10-digit mobile"
                  value={supPhone}
                  onChange={(e) => setSupPhone(e.target.value)}
                />
                <Input
                  placeholder="GSTIN (optional)"
                  value={supGstin}
                  onChange={(e) => setSupGstin(e.target.value)}
                />
                <Button type="submit" disabled={busy}>
                  <Plus className="h-4 w-4" />
                  Add Supplier
                </Button>
              </form>
            </CardContent>
          </Card>

          {payTarget && (
            <Card className="border-indigo-300 dark:border-indigo-800">
              <CardHeader>
                <h3 className="font-semibold">
                  Record Payment to {payTarget.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Outstanding Balance:{" "}
                  {formatInr(payTarget.outstanding_balance)}
                </p>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleRecordPayment}
                  className="grid gap-3 sm:grid-cols-4"
                >
                  <Input
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="Amount ₹"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    required
                  />
                  <select
                    value={payMethod}
                    onChange={(e) =>
                      setPayMethod(e.target.value as typeof payMethod)
                    }
                    className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="card">Card</option>
                    <option value="other">Other</option>
                  </select>
                  <Input
                    placeholder="Reference / UTR (optional)"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                  />
                  <div className="flex gap-2">
                    <Button type="submit" disabled={busy} className="flex-1">
                      Save
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setPayTarget(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <h2 className="font-semibold">Supplier Directory</h2>
            </CardHeader>
            <CardContent className="space-y-2">
              {suppliers.length === 0 ? (
                <p className="text-sm text-slate-500">No suppliers added yet.</p>
              ) : (
                suppliers.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800"
                  >
                    <div>
                      <p className="font-semibold">{s.name}</p>
                      <p className="text-xs text-slate-500">
                        {s.contact_person || "—"} · {s.phone_e164 || "No phone"}
                        {s.gstin ? ` · GSTIN: ${s.gstin}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge
                        variant={
                          Number(s.outstanding_balance) > 0
                            ? "warning"
                            : "success"
                        }
                      >
                        Balance: {formatInr(s.outstanding_balance)}
                      </Badge>
                      {Number(s.outstanding_balance) > 0 && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setPayTarget(s);
                            setPayAmount(String(s.outstanding_balance));
                          }}
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          Pay
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: HISTORY */}
      {tab === "history" && (
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Purchase Invoices</h2>
          </CardHeader>
          <CardContent className="space-y-2">
            {purchases.length === 0 ? (
              <p className="text-sm text-slate-500">
                No purchase invoices recorded yet.
              </p>
            ) : (
              purchases.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{p.invoice_number}</span>
                      <Badge
                        variant={
                          p.payment_status === "paid"
                            ? "success"
                            : p.payment_status === "partial"
                              ? "warning"
                              : "danger"
                        }
                      >
                        {p.payment_status}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-500">
                      {p.supplier_name} · Date: {p.invoice_date}
                    </p>
                  </div>
                  <div className="text-right text-xs">
                    <p className="text-sm font-bold">
                      {formatInr(p.total_amount)}
                    </p>
                    <p className="text-slate-500">
                      Paid: {formatInr(p.paid_amount)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
