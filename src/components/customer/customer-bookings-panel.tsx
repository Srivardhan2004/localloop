"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Package,
  Plus,
  ShoppingBag,
  Trash2,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AnimatedTabBar } from "@/components/ui/motion-primitives";
import type { CustomerOrderBooking } from "@/lib/bookings/order-bookings";

interface ShopServiceOption {
  id: string;
  name: string;
  category: string;
  durationMinutes: number;
  price: number;
}

interface ShopProductOption {
  id: string;
  name: string;
  variantName: string;
  unit: string;
  price: number;
}

interface BookableBusiness {
  id: string;
  name: string;
  city: string | null;
  categorySlug: string | null;
  categoryName: string;
  services: ShopServiceOption[];
  products: ShopProductOption[];
}

interface CustomerServiceAppointment {
  id: string;
  businessId: string;
  businessName: string;
  serviceName: string;
  scheduledAt: string;
  status: string;
  notes: string | null;
  createdAt: string;
}

interface DraftOrderItem {
  key: string;
  productId: string | null;
  productName: string;
  variantName: string | null;
  unit: string;
  qty: number;
  unitPrice: number;
}

function getDefaultDateTimeLocal(): string {
  const dt = new Date(Date.now() + 2 * 60 * 60 * 1000);
  dt.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

function statusBadgeVariant(
  status: string
): "default" | "success" | "warning" | "danger" | "info" {
  switch (status) {
    case "completed":
    case "ready":
      return "success";
    case "confirmed":
    case "in_progress":
    case "scheduled":
      return "info";
    case "cancelled":
    case "no_show":
      return "danger";
    default:
      return "warning";
  }
}

export function CustomerBookingsPanel({ hasPhone }: { hasPhone: boolean }) {
  const [businesses, setBusinesses] = useState<BookableBusiness[]>([]);
  const [appointments, setAppointments] = useState<CustomerServiceAppointment[]>([]);
  const [orderBookings, setOrderBookings] = useState<CustomerOrderBooking[]>([]);
  const [loading, setLoading] = useState(true);

  const [mode, setMode] = useState<"service" | "order">("service");
  const [selectedBizId, setSelectedBizId] = useState("");

  // Service booking state
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [customServiceName, setCustomServiceName] = useState("");
  const [scheduledAt, setScheduledAt] = useState(getDefaultDateTimeLocal);
  const [vehicleReg, setVehicleReg] = useState("");
  const [serviceNotes, setServiceNotes] = useState("");

  // Order booking state
  const [selectedProductId, setSelectedProductId] = useState("");
  const [customItemName, setCustomItemName] = useState("");
  const [customItemQty, setCustomItemQty] = useState("1");
  const [draftItems, setDraftItems] = useState<DraftOrderItem[]>([]);
  const [fulfillmentType, setFulfillmentType] = useState<"pickup" | "delivery">(
    "pickup"
  );
  const [preferredAt, setPreferredAt] = useState(getDefaultDateTimeLocal);
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [orderNotes, setOrderNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/customer/bookings");
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as {
          businesses?: BookableBusiness[];
          appointments?: CustomerServiceAppointment[];
          orderBookings?: CustomerOrderBooking[];
        };
        if (cancelled) return;
        const list = json.businesses ?? [];
        setBusinesses(list);
        setAppointments(json.appointments ?? []);
        setOrderBookings(json.orderBookings ?? []);
        if (list.length > 0) {
          setSelectedBizId((prev) => prev || list[0].id);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedBiz = useMemo(
    () => businesses.find((b) => b.id === selectedBizId) ?? null,
    [businesses, selectedBizId]
  );

  function handleBusinessChange(nextId: string) {
    setSelectedBizId(nextId);
    setSelectedServiceId("");
    setCustomServiceName("");
    setSelectedProductId("");
    setDraftItems([]);
  }

  function addCatalogProductToOrder() {
    if (!selectedBiz) return;
    const prod = selectedBiz.products.find((p) => p.id === selectedProductId);
    if (!prod) return;
    const qty = Math.max(1, Number(customItemQty) || 1);
    setDraftItems((prev) => {
      const idx = prev.findIndex((i) => i.productId === prod.id);
      if (idx >= 0) {
        const next = prev.slice();
        next[idx] = { ...next[idx], qty: next[idx].qty + qty };
        return next;
      }
      return [
        ...prev,
        {
          key: prod.id,
          productId: prod.id,
          productName: prod.name,
          variantName: prod.variantName,
          unit: prod.unit,
          qty,
          unitPrice: prod.price,
        },
      ];
    });
    setSelectedProductId("");
    setCustomItemQty("1");
  }

  function addCustomItemToOrder() {
    const clean = customItemName.trim();
    if (!clean) return;
    const qty = Math.max(1, Number(customItemQty) || 1);
    setDraftItems((prev) => [
      ...prev,
      {
        key: `custom-${Date.now()}-${Math.random()}`,
        productId: null,
        productName: clean,
        variantName: null,
        unit: "pcs",
        qty,
        unitPrice: 0,
      },
    ]);
    setCustomItemName("");
    setCustomItemQty("1");
  }

  async function handleSubmitService(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBiz || submitting) return;
    const chosenService = selectedBiz.services.find(
      (s) => s.id === selectedServiceId
    );
    const serviceName =
      chosenService?.name ?? customServiceName.trim();

    if (!serviceName) {
      setError("Please select a service or enter a custom service request.");
      return;
    }

    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/customer/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingType: "service",
          businessId: selectedBiz.id,
          serviceId: chosenService?.id ?? null,
          serviceName,
          scheduledAt,
          vehicleRegistration: vehicleReg.trim() || null,
          notes: serviceNotes.trim() || null,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        appointment?: CustomerServiceAppointment;
      };
      if (!res.ok || !json.appointment) {
        setError(json.error ?? "Failed to request service appointment.");
        return;
      }
      setAppointments((prev) => [json.appointment!, ...prev]);
      setNotice(
        `Appointment scheduled at ${selectedBiz.name} for ${json.appointment.serviceName}!`
      );
      setCustomServiceName("");
      setServiceNotes("");
      setVehicleReg("");
    } catch {
      setError("Network error booking appointment.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBiz || submitting) return;

    let finalItems = draftItems;
    if (finalItems.length === 0 && customItemName.trim()) {
      finalItems = [
        {
          key: `custom-${Date.now()}`,
          productId: null,
          productName: customItemName.trim(),
          variantName: null,
          unit: "pcs",
          qty: Math.max(1, Number(customItemQty) || 1),
          unitPrice: 0,
        },
      ];
    }

    if (finalItems.length === 0) {
      setError("Add at least one item from the catalog or type your item request.");
      return;
    }

    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/customer/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingType: "order",
          businessId: selectedBiz.id,
          fulfillmentType,
          preferredAt,
          deliveryAddress:
            fulfillmentType === "delivery"
              ? deliveryAddress.trim() || null
              : null,
          notes: orderNotes.trim() || null,
          items: finalItems.map((i) => ({
            productId: i.productId,
            productName: i.productName,
            variantName: i.variantName,
            unit: i.unit,
            qty: i.qty,
            unitPrice: i.unitPrice,
          })),
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        orderBooking?: CustomerOrderBooking;
      };
      if (!res.ok || !json.orderBooking) {
        setError(json.error ?? "Failed to submit order booking.");
        return;
      }
      setOrderBookings((prev) => [json.orderBooking!, ...prev]);
      setNotice(
        `Order booking ${json.orderBooking.bookingCode} sent to ${selectedBiz.name}!`
      );
      setDraftItems([]);
      setCustomItemName("");
      setOrderNotes("");
    } catch {
      setError("Network error submitting order booking.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel(
    bookingType: "service" | "order",
    bookingId: string
  ) {
    setCancellingId(bookingId);
    setError(null);
    try {
      const res = await fetch("/api/customer/bookings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingType, bookingId }),
      });
      if (!res.ok) {
        const j = (await res.json()) as { error?: string };
        setError(j.error ?? "Could not cancel booking.");
        return;
      }
      if (bookingType === "service") {
        setAppointments((prev) =>
          prev.map((a) =>
            a.id === bookingId ? { ...a, status: "cancelled" } : a
          )
        );
      } else {
        setOrderBookings((prev) =>
          prev.map((o) =>
            o.id === bookingId ? { ...o, status: "cancelled" } : o
          )
        );
      }
    } finally {
      setCancellingId(null);
    }
  }

  const draftTotal = draftItems.reduce(
    (s, i) => s + i.qty * (i.unitPrice || 0),
    0
  );

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Booking Request Form */}
      <Card className="lg:col-span-6">
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-5 w-5 text-indigo-600" />
              <div>
                <h2 className="font-semibold">
                  Book Service Appointment or Product Order
                </h2>
                <p className="text-xs text-slate-500">
                  Request a service slot or pre-book items directly from local shops.
                </p>
              </div>
            </div>
          </div>

          <AnimatedTabBar
            activeTab={mode}
            onChange={(next) => {
              setMode(next);
              setError(null);
            }}
            tabs={[
              { id: "service", label: "Service Appointment" },
              { id: "order", label: "Order Booking Request" },
            ]}
          />
        </CardHeader>

        <CardContent className="space-y-4 text-xs">
          {!hasPhone && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              Verified 10-digit mobile number is required to submit bookings.
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
              {error}
            </div>
          )}
          {notice && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {loading ? (
            <p className="text-slate-500">Loading participating shops...</p>
          ) : businesses.length === 0 ? (
            <p className="text-slate-500">
              No approved businesses available for booking yet.
            </p>
          ) : (
            <>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Choose LocalLoop Shop
                </label>
                <select
                  value={selectedBizId}
                  onChange={(e) => handleBusinessChange(e.target.value)}
                  className="h-10 w-full rounded-lg border px-3 text-sm"
                >
                  {businesses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} — {b.categoryName}
                      {b.city ? ` (${b.city})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              {mode === "service" ? (
                <form onSubmit={handleSubmitService} className="space-y-3">
                  {selectedBiz && selectedBiz.services.length > 0 && (
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Select Shop Service
                      </label>
                      <select
                        value={selectedServiceId}
                        onChange={(e) => setSelectedServiceId(e.target.value)}
                        className="h-10 w-full rounded-lg border px-3 text-sm"
                      >
                        <option value="">— Or type custom service below —</option>
                        {selectedBiz.services.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} · ₹{s.price} ({s.durationMinutes} min)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {!selectedServiceId && (
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Service Requested
                      </label>
                      <Input
                        value={customServiceName}
                        onChange={(e) => setCustomServiceName(e.target.value)}
                        placeholder="e.g. Haircut, Full Car Wash, AC Checkup, Fitness Trial"
                      />
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Preferred Date &amp; Time
                      </label>
                      <Input
                        type="datetime-local"
                        required
                        value={scheduledAt}
                        onChange={(e) => setScheduledAt(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Vehicle No. (Optional)
                      </label>
                      <Input
                        value={vehicleReg}
                        onChange={(e) => setVehicleReg(e.target.value)}
                        placeholder="e.g. TS09AB1234"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Notes for Shop (Optional)
                    </label>
                    <Input
                      value={serviceNotes}
                      onChange={(e) => setServiceNotes(e.target.value)}
                      placeholder="Any special request or preferred staff..."
                    />
                  </div>

                  <Button
                    type="submit"
                    disabled={submitting || !hasPhone}
                    className="w-full"
                  >
                    <Wrench className="h-4 w-4" />
                    {submitting
                      ? "Booking Appointment..."
                      : "Request Service Appointment"}
                  </Button>
                </form>
              ) : (
                <form onSubmit={handleSubmitOrder} className="space-y-3">
                  {selectedBiz && selectedBiz.products.length > 0 && (
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Add From Shop Catalogue
                      </label>
                      <div className="flex gap-2">
                        <select
                          value={selectedProductId}
                          onChange={(e) => setSelectedProductId(e.target.value)}
                          className="h-10 flex-1 rounded-lg border px-3 text-xs"
                        >
                          <option value="">Choose item from shop...</option>
                          {selectedBiz.products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                              {p.variantName && p.variantName !== "Standard"
                                ? ` (${p.variantName})`
                                : ""}{" "}
                              — ₹{p.price}/{p.unit}
                            </option>
                          ))}
                        </select>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={!selectedProductId}
                          onClick={addCatalogProductToOrder}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Or Enter Custom Item / Medicine / Grocery List
                    </label>
                    <div className="flex gap-2">
                      <Input
                        value={customItemName}
                        onChange={(e) => setCustomItemName(e.target.value)}
                        placeholder="e.g. Basmati Rice 5kg / Paracetamol Strip"
                        className="flex-1"
                      />
                      <Input
                        type="number"
                        min={1}
                        step="1"
                        value={customItemQty}
                        onChange={(e) => setCustomItemQty(e.target.value)}
                        className="w-20"
                        placeholder="Qty"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!customItemName.trim()}
                        onClick={addCustomItemToOrder}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  {draftItems.length > 0 && (
                    <div className="space-y-1.5 rounded-xl border border-slate-200 p-2.5 dark:border-purple-500/25">
                      <p className="font-semibold">
                        Order Items ({draftItems.length})
                        {draftTotal > 0 ? ` · Est. ₹${draftTotal.toLocaleString("en-IN")}` : ""}
                      </p>
                      {draftItems.map((item) => (
                        <div
                          key={item.key}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span>
                            {item.productName} × {item.qty} {item.unit}
                            {item.unitPrice > 0
                              ? ` (₹${(item.qty * item.unitPrice).toLocaleString("en-IN")})`
                              : ""}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setDraftItems((prev) =>
                                prev.filter((d) => d.key !== item.key)
                              )
                            }
                            className="text-rose-500 hover:text-rose-400 cursor-pointer"
                            aria-label="Remove item"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Fulfillment
                      </label>
                      <select
                        value={fulfillmentType}
                        onChange={(e) =>
                          setFulfillmentType(
                            e.target.value as "pickup" | "delivery"
                          )
                        }
                        className="h-10 w-full rounded-lg border px-3 text-sm"
                      >
                        <option value="pickup">Self Pickup at Shop</option>
                        <option value="delivery">Local Shop Delivery</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Preferred Time
                      </label>
                      <Input
                        type="datetime-local"
                        required
                        value={preferredAt}
                        onChange={(e) => setPreferredAt(e.target.value)}
                      />
                    </div>
                  </div>

                  {fulfillmentType === "delivery" && (
                    <Input
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="Delivery street address / landmark"
                    />
                  )}

                  <Input
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    placeholder="Notes (e.g. pack separately, call when ready)"
                  />

                  <Button
                    type="submit"
                    disabled={submitting || !hasPhone}
                    className="w-full"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    {submitting
                      ? "Sending Booking..."
                      : "Submit Order Booking Request"}
                  </Button>
                </form>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Live Tracker of Appointments + Order Bookings */}
      <Card className="lg:col-span-6">
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Package className="h-5 w-5 text-indigo-600" />
            <div>
              <h2 className="font-semibold">
                My Appointments &amp; Order Bookings
              </h2>
              <p className="text-xs text-slate-500">
                Track shop confirmations and pickup/appointment status live.
              </p>
            </div>
          </div>
          <Badge variant="info">
            {appointments.length + orderBookings.length} total
          </Badge>
        </CardHeader>

        <CardContent className="space-y-3 text-xs max-h-[540px] overflow-y-auto">
          {appointments.length === 0 && orderBookings.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-slate-500 dark:border-purple-500/25">
              <Clock className="mx-auto mb-2 h-6 w-6 opacity-70" />
              No service appointments or order bookings submitted yet.
            </div>
          ) : (
            <>
              {orderBookings.map((o) => (
                <div
                  key={o.id}
                  className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-purple-500/25"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-sm">
                        {o.bookingCode} · {o.businessName}
                      </span>
                      <p className="text-slate-500">
                        {o.fulfillmentType.toUpperCase()} ·{" "}
                        {new Date(o.preferredAt).toLocaleString()}
                      </p>
                    </div>
                    <Badge variant={statusBadgeVariant(o.status)}>
                      {o.status}
                    </Badge>
                  </div>

                  <p className="text-slate-600 dark:text-slate-300">
                    {o.items
                      .map((i) => `${i.productName} × ${i.qty}`)
                      .join(", ")}
                    {o.totalEstimatedAmount > 0
                      ? ` · Est. ₹${o.totalEstimatedAmount.toLocaleString("en-IN")}`
                      : ""}
                  </p>

                  {o.vendorNote && (
                    <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] dark:bg-[#090611]">
                      Shop Note: {o.vendorNote}
                    </p>
                  )}

                  {(o.status === "pending" || o.status === "confirmed") && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={cancellingId === o.id}
                      onClick={() => void handleCancel("order", o.id)}
                    >
                      {cancellingId === o.id ? "Cancelling..." : "Cancel Booking"}
                    </Button>
                  )}
                </div>
              ))}

              {appointments.map((a) => (
                <div
                  key={a.id}
                  className="space-y-1.5 rounded-xl border border-slate-200 p-3 dark:border-purple-500/25"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-sm">
                        {a.serviceName} · {a.businessName}
                      </span>
                      <p className="text-slate-500">
                        Service Appointment ·{" "}
                        {new Date(a.scheduledAt).toLocaleString()}
                      </p>
                    </div>
                    <Badge variant={statusBadgeVariant(a.status)}>
                      {a.status}
                    </Badge>
                  </div>
                  {a.notes && (
                    <p className="text-[11px] text-slate-500">{a.notes}</p>
                  )}
                  {(a.status === "scheduled" || a.status === "in_progress") && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={cancellingId === a.id}
                      onClick={() => void handleCancel("service", a.id)}
                    >
                      {cancellingId === a.id
                        ? "Cancelling..."
                        : "Cancel Appointment"}
                    </Button>
                  )}
                </div>
              ))}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
