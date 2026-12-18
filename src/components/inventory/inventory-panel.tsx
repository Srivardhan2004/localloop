"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { readSheet } from "read-excel-file/browser";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  PackagePlus,
  Plus,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type {
  InventoryBatchView,
  InventoryProductView,
  InventorySnapshot,
} from "@/lib/inventory/access";
import {
  mapSpreadsheetRowsToProducts,
  parseCsvRows,
  SAMPLE_IMPORT_CSV,
  type ParsedImportRow,
} from "@/lib/inventory/import-parser";

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function InventoryPanel({
  initialSnapshot,
  expiryPageHref = "/vendor/expiry",
}: {
  initialSnapshot: InventorySnapshot;
  expiryPageHref?: string;
}) {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<InventorySnapshot>(initialSnapshot);
  const [activeTab, setActiveTab] = useState<"catalog" | "add" | "import">(
    "catalog"
  );

  // Filters
  const [search, setSearch] = useState("");
  const [stockFilter, setStockFilter] = useState<
    "all" | "low" | "out" | "expiring" | "expired"
  >("all");

  // Add Product Form State
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [barcode, setBarcode] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [brand, setBrand] = useState("");
  const [unit, setUnit] = useState("pcs");
  const [size, setSize] = useState("");
  const [colour, setColour] = useState("");
  const [purchaseCost, setPurchaseCost] = useState("");
  const [mrp, setMrp] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [quantity, setQuantity] = useState("10");
  const [batchNumber, setBatchNumber] = useState("BATCH-01");
  const [supplierName, setSupplierName] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [lowStockThreshold, setLowStockThreshold] = useState("5");
  const [branchId, setBranchId] = useState(
    initialSnapshot.branches[0]?.id ?? ""
  );

  // Quick Batch / Variant / Adjust Modals (Inline Drawers)
  const [adjustTarget, setAdjustTarget] = useState<InventoryBatchView | null>(
    null
  );
  const [adjustType, setAdjustType] = useState<
    "manual_add" | "adjustment_remove" | "damaged" | "returned"
  >("manual_add");
  const [adjustQty, setAdjustQty] = useState("1");
  const [adjustReason, setAdjustReason] = useState("");

  const [variantTarget, setVariantTarget] =
    useState<InventoryProductView | null>(null);
  const [varSize, setVarSize] = useState("");
  const [varColour, setVarColour] = useState("");
  const [varCost, setVarCost] = useState("");
  const [varMrp, setVarMrp] = useState("");
  const [varPrice, setVarPrice] = useState("");
  const [varQty, setVarQty] = useState("10");

  // Excel / CSV Import State
  const [importRows, setImportRows] = useState<ParsedImportRow[]>([]);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [pastedCsv, setPastedCsv] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function refreshSnapshot() {
    const res = await fetch("/api/inventory");
    if (res.ok) {
      const next = (await res.json()) as InventorySnapshot;
      setSnapshot(next);
    }
    router.refresh();
  }

  async function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          sku,
          barcode,
          categoryName,
          brand,
          unit,
          size,
          colour,
          purchaseCost: Number(purchaseCost) || 0,
          mrp: Number(mrp) || 0,
          sellingPrice: Number(sellingPrice) || 0,
          quantity: Number(quantity) || 0,
          batchNumber: batchNumber || "BATCH-01",
          supplierName,
          expiryDate: expiryDate || null,
          lowStockThreshold: Number(lowStockThreshold) || 5,
          branchId: branchId || null,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to add product.");
        return;
      }

      setName("");
      setSku("");
      setBarcode("");
      setSize("");
      setColour("");
      setPurchaseCost("");
      setMrp("");
      setSellingPrice("");
      setExpiryDate("");
      setMessage("Product and initial stock batch saved.");
      setActiveTab("catalog");
      await refreshSnapshot();
    } catch {
      setError("Network error while saving product.");
    } finally {
      setBusy(false);
    }
  }

  async function handleStockAdjust(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustTarget) return;
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      const res = await fetch("/api/inventory/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchId: adjustTarget.id,
          movementType: adjustType,
          quantity: Number(adjustQty) || 0,
          reason: adjustReason,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Stock adjustment failed.");
        return;
      }

      setMessage(
        `Updated batch ${adjustTarget.batch_number} (${adjustType.replace(/_/g, " ")}).`
      );
      setAdjustTarget(null);
      setAdjustQty("1");
      setAdjustReason("");
      await refreshSnapshot();
    } catch {
      setError("Network error adjusting stock.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddVariant(e: React.FormEvent) {
    e.preventDefault();
    if (!variantTarget) return;
    setError(null);
    setMessage(null);
    setBusy(true);

    const label =
      [varSize, varColour].filter(Boolean).join(" / ") || "Standard Variant";

    try {
      const res = await fetch("/api/inventory/variants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: variantTarget.id,
          size: varSize,
          colour: varColour,
          variantName: label,
          purchaseCost: Number(varCost) || 0,
          mrp: Number(varMrp) || 0,
          sellingPrice: Number(varPrice) || 0,
          quantity: Number(varQty) || 0,
          branchId: branchId || null,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to add variant.");
        return;
      }

      setMessage(`Added variant "${label}" to ${variantTarget.name}.`);
      setVariantTarget(null);
      setVarSize("");
      setVarColour("");
      await refreshSnapshot();
    } catch {
      setError("Network error adding variant.");
    } finally {
      setBusy(false);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setImportErrors([]);
    setImportRows([]);

    try {
      let rawRows: unknown[][] = [];
      if (file.name.toLowerCase().endsWith(".csv")) {
        const text = await file.text();
        rawRows = parseCsvRows(text);
      } else {
        rawRows = (await readSheet(file)) as unknown[][];
      }

      const parsed = mapSpreadsheetRowsToProducts(rawRows);
      setImportRows(parsed.items);
      setImportErrors(parsed.errors);
    } catch {
      setError(
        "Could not read file. Upload a valid .xlsx Excel workbook or .csv file."
      );
    }
  }

  async function handleCommitImport() {
    if (importRows.length === 0) return;
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      const res = await fetch("/api/inventory/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: branchId || null,
          items: importRows,
        }),
      });
      const data = (await res.json()) as {
        importedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Import failed.");
        return;
      }

      setMessage(`Imported ${data.importedCount ?? importRows.length} products.`);
      setImportRows([]);
      setActiveTab("catalog");
      await refreshSnapshot();
    } catch {
      setError("Network error during bulk import.");
    } finally {
      setBusy(false);
    }
  }

  function downloadSampleCsv() {
    const blob = new Blob([SAMPLE_IMPORT_CSV], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "localloop-products-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const filteredProducts = snapshot.products.filter((p) => {
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const matches =
        p.name.toLowerCase().includes(q) ||
        (p.barcode ?? "").toLowerCase().includes(q) ||
        (p.sku ?? "").toLowerCase().includes(q) ||
        (p.category_name ?? "").toLowerCase().includes(q);
      if (!matches) return false;
    }

    if (stockFilter === "low") {
      return p.total_available > 0 && p.total_available <= p.low_stock_threshold;
    }
    if (stockFilter === "out") {
      return p.total_available <= 0;
    }
    if (stockFilter === "expiring") {
      return p.batches.some((b) =>
        ["expiring_3d", "expiring_7d", "expiring_15d", "expiring_30d"].includes(
          b.expiry_bucket
        )
      );
    }
    if (stockFilter === "expired") {
      return p.batches.some((b) => b.expiry_bucket === "expired");
    }
    return true;
  });

  if (snapshot.migrationMissing) {
    return (
      <Card className="border-amber-200 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/30">
        <CardContent className="pt-6 pb-6 text-sm text-amber-900 dark:text-amber-200">
          Phase 3 inventory tables are not installed yet. Run{" "}
          <code>supabase/migrations/0003_phase3_retail_inventory.sql</code> in
          your Supabase SQL Editor to activate inventory management.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Retail Financial & Stock Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {snapshot.canViewCostPrice && (
          <Card>
            <CardHeader>
              <p className="text-xs font-medium uppercase text-slate-500">
                Inventory Purchase Cost
              </p>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">
                {formatInr(snapshot.metrics.inventoryPurchaseCost)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Total purchased investment across batches
              </p>
            </CardContent>
          </Card>
        )}

        {snapshot.canViewCostPrice && (
          <Card>
            <CardHeader>
              <p className="text-xs font-medium uppercase text-slate-500">
                Current Stock Cost
              </p>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">
                {formatInr(snapshot.metrics.currentStockCost)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Sellable inventory valued at cost
              </p>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Stock at Selling Price
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {formatInr(snapshot.metrics.stockAtSellingPrice)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Reflects approved clearance prices
            </p>
          </CardContent>
        </Card>

        {snapshot.canViewCostPrice ? (
          <Card>
            <CardHeader>
              <p className="text-xs font-medium uppercase text-slate-500">
                Potential Gross Margin
              </p>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-emerald-600">
                {formatInr(snapshot.metrics.potentialGrossMargin)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Illustrative only; expenses, taxes & unsold stock also apply.
              </p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <p className="text-xs font-medium uppercase text-slate-500">
                Active Products
              </p>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">
                {snapshot.metrics.totalProducts}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Cost & margin metrics restricted to owner
              </p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Button
            variant={activeTab === "catalog" ? "primary" : "outline"}
            size="sm"
            onClick={() => setActiveTab("catalog")}
          >
            Products & Batches ({snapshot.metrics.totalProducts})
          </Button>
          {snapshot.canManageInventory && (
            <>
              <Button
                variant={activeTab === "add" ? "primary" : "outline"}
                size="sm"
                onClick={() => setActiveTab("add")}
              >
                <PackagePlus className="h-4 w-4" />
                Add Product
              </Button>
              <Button
                variant={activeTab === "import" ? "primary" : "outline"}
                size="sm"
                onClick={() => setActiveTab("import")}
              >
                <FileSpreadsheet className="h-4 w-4" />
                Import Excel / CSV
              </Button>
            </>
          )}
        </div>

        <Link href={expiryPageHref}>
          <Button variant="outline" size="sm">
            Expiry Alert Centre (
            {snapshot.metrics.expiringSoonBatches +
              snapshot.metrics.expiredBatches}
            )
          </Button>
        </Link>
      </div>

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

      {/* TAB 1: CATALOG & FEFO BATCHES */}
      {activeTab === "catalog" && (
        <Card>
          <CardHeader className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by product name, barcode, SKU, or category..."
                  className="pl-9"
                />
              </div>

              <select
                value={stockFilter}
                onChange={(e) =>
                  setStockFilter(e.target.value as typeof stockFilter)
                }
                className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="all">
                  All Products ({snapshot.metrics.totalProducts})
                </option>
                <option value="low">
                  Low Stock ({snapshot.metrics.lowStockProducts})
                </option>
                <option value="out">
                  Out of Stock ({snapshot.metrics.outOfStockProducts})
                </option>
                <option value="expiring">Expiring Soon</option>
                <option value="expired">Expired / Blocked</option>
              </select>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {filteredProducts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700">
                No products match your filter. Add a product manually or import
                from Excel/CSV.
              </div>
            ) : (
              filteredProducts.map((product) => {
                const isOut = product.total_available <= 0;
                const isLow =
                  !isOut &&
                  product.total_available <= product.low_stock_threshold;

                return (
                  <div
                    key={product.id}
                    className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold">{product.name}</h3>
                          {product.category_name && (
                            <Badge variant="default">
                              {product.category_name}
                            </Badge>
                          )}
                          {isOut ? (
                            <Badge variant="danger">Out of stock</Badge>
                          ) : isLow ? (
                            <Badge variant="warning">
                              Low stock ({product.total_available} {product.unit})
                            </Badge>
                          ) : (
                            <Badge variant="success">
                              {product.total_available} {product.unit} available
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          {product.brand ? `Brand: ${product.brand} · ` : ""}
                          {product.sku ? `SKU: ${product.sku} · ` : ""}
                          {product.barcode ? `Barcode: ${product.barcode}` : ""}
                        </p>
                      </div>

                      {snapshot.canManageInventory && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setVariantTarget(product);
                            setVarCost(
                              String(product.variants[0]?.purchase_cost ?? 0)
                            );
                            setVarMrp(String(product.variants[0]?.mrp ?? 0));
                            setVarPrice(
                              String(product.variants[0]?.selling_price ?? 0)
                            );
                          }}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add Variant
                        </Button>
                      )}
                    </div>

                    {/* Batches (FEFO ordered) */}
                    <div className="space-y-2">
                      {product.batches.map((batch) => (
                        <div
                          key={batch.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-950"
                        >
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium">
                                {batch.variant_name} · Batch {batch.batch_number}
                              </span>
                              {batch.is_blocked ||
                              batch.expiry_bucket === "expired" ? (
                                <Badge variant="danger">
                                  Blocked / Expired
                                </Badge>
                              ) : batch.clearance_approved &&
                                batch.clearance_price ? (
                                <Badge variant="warning">
                                  Clearance {formatInr(batch.clearance_price)}
                                </Badge>
                              ) : null}
                              {batch.expiry_date && (
                                <span className="text-slate-500">
                                  Exp: {batch.expiry_date}
                                </span>
                              )}
                            </div>
                            <p className="text-slate-500">
                              Avail: <strong>{batch.qty_available}</strong>{" "}
                              {product.unit} · Sell:{" "}
                              <strong>{formatInr(batch.selling_price)}</strong>{" "}
                              (MRP {formatInr(batch.mrp)})
                              {batch.purchase_cost !== null &&
                                ` · Cost: ${formatInr(batch.purchase_cost)}`}
                              {batch.supplier_name &&
                                ` · Supplier: ${batch.supplier_name}`}
                            </p>
                          </div>

                          {snapshot.canManageInventory && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setAdjustTarget(batch)}
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5" />
                              Adjust Stock
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      )}

      {/* INLINE STOCK ADJUSTMENT PANEL */}
      {adjustTarget && (
        <Card className="border-indigo-300 dark:border-indigo-800">
          <CardHeader>
            <h3 className="font-semibold">
              Adjust Stock: {adjustTarget.product_name} (Batch{" "}
              {adjustTarget.batch_number})
            </h3>
            <p className="text-xs text-slate-500">
              Current available: {adjustTarget.qty_available}{" "}
              {adjustTarget.unit}
            </p>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleStockAdjust}
              className="grid gap-3 sm:grid-cols-4"
            >
              <select
                value={adjustType}
                onChange={(e) =>
                  setAdjustType(e.target.value as typeof adjustType)
                }
                className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="manual_add">+ Add Stock</option>
                <option value="adjustment_remove">- Remove Stock</option>
                <option value="damaged">- Mark Damaged</option>
                <option value="returned">- Customer/Supplier Return</option>
              </select>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                value={adjustQty}
                onChange={(e) => setAdjustQty(e.target.value)}
                placeholder="Quantity"
                required
              />
              <Input
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="Reason (optional)"
              />
              <div className="flex gap-2">
                <Button type="submit" disabled={busy} className="flex-1">
                  Save
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setAdjustTarget(null)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* INLINE ADD VARIANT PANEL (Size/Colour) */}
      {variantTarget && (
        <Card className="border-indigo-300 dark:border-indigo-800">
          <CardHeader>
            <h3 className="font-semibold">
              Add Variant to {variantTarget.name}
            </h3>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleAddVariant}
              className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6"
            >
              <Input
                placeholder="Size (e.g. M / L)"
                value={varSize}
                onChange={(e) => setVarSize(e.target.value)}
              />
              <Input
                placeholder="Colour (e.g. Blue)"
                value={varColour}
                onChange={(e) => setVarColour(e.target.value)}
              />
              <Input
                type="number"
                placeholder="Cost ₹"
                value={varCost}
                onChange={(e) => setVarCost(e.target.value)}
                required
              />
              <Input
                type="number"
                placeholder="MRP ₹"
                value={varMrp}
                onChange={(e) => setVarMrp(e.target.value)}
                required
              />
              <Input
                type="number"
                placeholder="Selling ₹"
                value={varPrice}
                onChange={(e) => setVarPrice(e.target.value)}
                required
              />
              <div className="flex gap-2">
                <Input
                  type="number"
                  placeholder="Qty"
                  value={varQty}
                  onChange={(e) => setVarQty(e.target.value)}
                  required
                />
                <Button type="submit" disabled={busy}>
                  Add
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setVariantTarget(null)}
                >
                  ✕
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* TAB 2: ADD PRODUCT MANUALLY */}
      {activeTab === "add" && snapshot.canManageInventory && (
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Add Product & Initial Stock Batch</h2>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddProduct} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Input
                  placeholder="Product name (e.g. Rice 25 kg)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
                <Input
                  placeholder="Category (e.g. Grains, Dairy)"
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                />
                <Input
                  placeholder="Brand (optional)"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <Input
                  placeholder="SKU (optional)"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                />
                <Input
                  placeholder="Barcode (optional)"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                />
                <Input
                  placeholder="Unit (pcs, kg, bag, pack)"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  required
                />
                <select
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  {snapshot.branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Purchase Cost ₹"
                  value={purchaseCost}
                  onChange={(e) => setPurchaseCost(e.target.value)}
                  required
                />
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="MRP ₹"
                  value={mrp}
                  onChange={(e) => setMrp(e.target.value)}
                  required
                />
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Selling Price ₹"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  required
                />
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Quantity"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  required
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-5">
                <Input
                  placeholder="Batch No (e.g. B-01)"
                  value={batchNumber}
                  onChange={(e) => setBatchNumber(e.target.value)}
                  required
                />
                <Input
                  placeholder="Supplier (optional)"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                />
                <Input
                  type="date"
                  title="Expiry Date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                />
                <Input
                  placeholder="Size (clothing)"
                  value={size}
                  onChange={(e) => setSize(e.target.value)}
                />
                <Input
                  placeholder="Colour (clothing)"
                  value={colour}
                  onChange={(e) => setColour(e.target.value)}
                />
              </div>

              <div className="flex items-center gap-4">
                <div className="w-48">
                  <Input
                    type="number"
                    min="0"
                    placeholder="Low stock alert qty"
                    value={lowStockThreshold}
                    onChange={(e) => setLowStockThreshold(e.target.value)}
                  />
                </div>
                <Button type="submit" disabled={busy}>
                  <PackagePlus className="h-4 w-4" />
                  {busy ? "Saving..." : "Save Product"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* TAB 3: EXCEL / CSV BULK IMPORT */}
      {activeTab === "import" && snapshot.canManageInventory && (
        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">
                Import Products from Excel (.xlsx) or CSV
              </h2>
              <p className="text-xs text-slate-500">
                Preview your spreadsheet rows before saving to inventory
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={downloadSampleCsv}
            >
              <Download className="h-4 w-4" />
              Download Sample CSV
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <input
              type="file"
              accept=".xlsx,.csv"
              onChange={handleFileSelect}
              className="block w-full text-sm file:mr-4 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100 dark:file:bg-indigo-950 dark:file:text-indigo-300"
            />

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/40">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Or paste CSV directly (supports{" "}
                <code>Code,Product,Category,Qty on hand,Selling / unit</code> as
                well as full template columns):
              </p>
              <textarea
                rows={4}
                value={pastedCsv}
                onChange={(e) => setPastedCsv(e.target.value)}
                placeholder={`Code,Product,Category,Qty on hand,Selling / unit\n2FT-1INCH-GOLD-PATTI,2 ft 1inch gold patti,Other,46 PCS,100`}
                className="w-full rounded-lg border border-slate-200 bg-white p-2 text-xs font-mono dark:border-slate-800 dark:bg-slate-950"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (!pastedCsv.trim()) return;
                  setError(null);
                  const rawRows = parseCsvRows(pastedCsv);
                  const parsed = mapSpreadsheetRowsToProducts(rawRows);
                  setImportRows(parsed.items);
                  setImportErrors(parsed.errors);
                }}
              >
                Preview Pasted CSV
              </Button>
            </div>

            {importErrors.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                {importErrors.map((err) => (
                  <p key={err}>{err}</p>
                ))}
              </div>
            )}

            {importRows.length > 0 && (
              <div className="space-y-3">
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-900">
                      <tr>
                        <th className="p-2.5">Product</th>
                        <th className="p-2.5">Category</th>
                        <th className="p-2.5">Cost</th>
                        <th className="p-2.5">MRP</th>
                        <th className="p-2.5">Selling</th>
                        <th className="p-2.5">Qty</th>
                        <th className="p-2.5">Expiry</th>
                      </tr>
                    </thead>
                    <tbody>
                      {importRows.slice(0, 25).map((row) => (
                        <tr
                          key={row.rowNumber}
                          className="border-t border-slate-200 dark:border-slate-800"
                        >
                          <td className="p-2.5 font-medium">{row.name}</td>
                          <td className="p-2.5">{row.category || "—"}</td>
                          <td className="p-2.5">{formatInr(row.purchaseCost)}</td>
                          <td className="p-2.5">{formatInr(row.mrp)}</td>
                          <td className="p-2.5">{formatInr(row.sellingPrice)}</td>
                          <td className="p-2.5">
                            {row.quantity} {row.unit}
                          </td>
                          <td className="p-2.5">{row.expiryDate ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {importRows.length > 25 && (
                  <p className="text-xs text-slate-500">
                    Showing first 25 of {importRows.length} parsed products. All{" "}
                    {importRows.length} products will be imported.
                  </p>
                )}

                <Button onClick={handleCommitImport} disabled={busy}>
                  {busy
                    ? "Importing..."
                    : `Import ${importRows.length} Products`}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* RECENT STOCK MOVEMENTS */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Recent Stock Movements</h2>
        </CardHeader>
        <CardContent>
          {snapshot.movements.length === 0 ? (
            <p className="text-sm text-slate-500">
              No stock movements recorded yet.
            </p>
          ) : (
            <div className="space-y-2 text-xs">
              {snapshot.movements.map((mov) => (
                <div
                  key={mov.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                >
                  <div>
                    <span className="font-semibold">{mov.product_name}</span>{" "}
                    <span className="text-slate-500">
                      ({mov.variant_name}
                      {mov.batch_number ? ` · ${mov.batch_number}` : ""})
                    </span>
                    {mov.reason && (
                      <span className="text-slate-500"> — {mov.reason}</span>
                    )}
                  </div>
                  <Badge
                    variant={mov.quantity_delta >= 0 ? "success" : "warning"}
                  >
                    {mov.quantity_delta >= 0 ? "+" : ""}
                    {mov.quantity_delta} ({mov.movement_type.replace(/_/g, " ")})
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
