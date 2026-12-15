"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Ban, CheckCircle2, ShieldAlert, Tag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type {
  InventoryBatchView,
  InventorySnapshot,
} from "@/lib/inventory/access";

const BUCKET_LABELS: Record<
  InventoryBatchView["expiry_bucket"],
  { label: string; variant: "danger" | "warning" | "info" | "default" }
> = {
  expired: { label: "Expired — Unsellable", variant: "danger" },
  expiring_3d: { label: "Expires in ≤ 3 days", variant: "danger" },
  expiring_7d: { label: "Expires in ≤ 7 days", variant: "warning" },
  expiring_15d: { label: "Expires in ≤ 15 days", variant: "warning" },
  expiring_30d: { label: "Expires in ≤ 30 days", variant: "info" },
  healthy: { label: "Healthy", variant: "default" },
  none: { label: "No expiry", variant: "default" },
};

export function ExpiryPanel({
  initialSnapshot,
}: {
  initialSnapshot: InventorySnapshot;
}) {
  const router = useRouter();
  const [queue, setQueue] = useState<InventoryBatchView[]>(
    initialSnapshot.expiryQueue
  );
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>(() => {
    const drafts: Record<string, string> = {};
    for (const b of initialSnapshot.expiryQueue) {
      if (b.clearance_price !== null) {
        drafts[b.id] = String(b.clearance_price);
      } else if (b.suggested_clearance) {
        drafts[b.id] = String(b.suggested_clearance.suggestedPrice);
      }
    }
    return drafts;
  });

  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function refreshQueue() {
    const res = await fetch("/api/inventory");
    if (res.ok) {
      const next = (await res.json()) as InventorySnapshot;
      setQueue(next.expiryQueue);
    }
    router.refresh();
  }

  async function handleClearanceAction(
    batch: InventoryBatchView,
    action: "approve_clearance" | "clear_clearance" | "block_expired"
  ) {
    setError(null);
    setMessage(null);
    setBusyId(batch.id);

    try {
      const res = await fetch("/api/inventory/expiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchId: batch.id,
          action,
          clearancePrice:
            action === "approve_clearance"
              ? Number(priceDrafts[batch.id])
              : undefined,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Action failed.");
        return;
      }

      setMessage(
        action === "approve_clearance"
          ? `Approved clearance price for ${batch.product_name} (Batch ${batch.batch_number}).`
          : action === "clear_clearance"
            ? `Removed clearance discount for ${batch.product_name}.`
            : `Blocked ${batch.product_name} (Batch ${batch.batch_number}) from sale.`
      );
      await refreshQueue();
    } catch {
      setError("Network error applying expiry action.");
    } finally {
      setBusyId(null);
    }
  }

  const { expiryCounts } = initialSnapshot.metrics;

  return (
    <div className="space-y-6">
      {/* Summary Buckets */}
      <div className="grid gap-3 sm:grid-cols-5">
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-rose-600">
              Expired (Blocked)
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-rose-600">
              {expiryCounts.expired}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-rose-500">
              ≤ 3 Days
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{expiryCounts.expiring_3d}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-amber-600">
              4–7 Days
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{expiryCounts.expiring_7d}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-amber-500">
              8–15 Days
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{expiryCounts.expiring_15d}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-indigo-600">
              16–30 Days
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{expiryCounts.expiring_30d}</p>
          </CardContent>
        </Card>
      </div>

      {/* Safety Notice */}
      <Card className="border-rose-200 bg-rose-50/50 dark:border-rose-900/60 dark:bg-rose-950/20">
        <CardContent className="flex items-start gap-3 pt-4 pb-4 text-xs text-rose-900 dark:text-rose-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>
            <strong>Expiry Safety Rule:</strong> LocalLoop suggests clearance
            discounts only for non-expired stock (requires owner approval).
            Expired batches are automatically blocked from sale and never
            discounted.
          </span>
        </CardContent>
      </Card>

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

      {/* FEFO Expiry Action List */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">
            FEFO Expiry Action Queue ({queue.length})
          </h2>
        </CardHeader>
        <CardContent className="space-y-3">
          {queue.length === 0 ? (
            <p className="text-sm text-slate-500">
              No batches are expiring within the next 30 days.
            </p>
          ) : (
            queue.map((batch) => {
              const meta = BUCKET_LABELS[batch.expiry_bucket];
              const isExpired = batch.expiry_bucket === "expired";

              return (
                <div
                  key={batch.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">
                        {batch.product_name}
                      </span>
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                      {batch.clearance_approved && batch.clearance_price && (
                        <Badge variant="info">
                          Active Clearance: ₹{batch.clearance_price}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      Batch {batch.batch_number} · Exp:{" "}
                      <strong>{batch.expiry_date}</strong> · Avail:{" "}
                      {batch.qty_available} {batch.unit} · Normal Selling: ₹
                      {batch.selling_price} (MRP ₹{batch.mrp})
                    </p>
                    {batch.suggested_clearance && !isExpired && (
                      <p className="text-xs text-indigo-600 dark:text-indigo-400">
                        Suggested clearance:{" "}
                        {batch.suggested_clearance.discountPercent}% off → ₹
                        {batch.suggested_clearance.suggestedPrice}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isExpired && initialSnapshot.canManageInventory && (
                      <>
                        <Input
                          type="number"
                          min="1"
                          step="1"
                          value={priceDrafts[batch.id] ?? ""}
                          onChange={(e) =>
                            setPriceDrafts((prev) => ({
                              ...prev,
                              [batch.id]: e.target.value,
                            }))
                          }
                          placeholder="Clearance ₹"
                          className="h-9 w-28 text-xs"
                        />
                        <Button
                          size="sm"
                          disabled={busyId === batch.id}
                          onClick={() =>
                            handleClearanceAction(batch, "approve_clearance")
                          }
                        >
                          <Tag className="h-3.5 w-3.5" />
                          Approve Clearance
                        </Button>
                        {batch.clearance_approved && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyId === batch.id}
                            onClick={() =>
                              handleClearanceAction(batch, "clear_clearance")
                            }
                          >
                            Reset
                          </Button>
                        )}
                      </>
                    )}

                    {isExpired && !batch.is_blocked && (
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={busyId === batch.id}
                        onClick={() =>
                          handleClearanceAction(batch, "block_expired")
                        }
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Block Expired Batch
                      </Button>
                    )}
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
