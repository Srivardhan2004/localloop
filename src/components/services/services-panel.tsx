"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  Car,
  CheckCircle2,
  Package,
  Plus,
  Scissors,
  Star,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type {
  CustomerOrderBooking,
  OrderBookingStatus,
} from "@/lib/bookings/order-bookings";
import type { ServiceAnalyticsSummary } from "@/lib/services/metrics";

export interface ServiceCatalogueItem {
  id: string;
  name: string;
  category: string;
  vehicle_type: string | null;
  duration_minutes: number;
  price: number;
  consumable_cost: number;
}

export interface VehicleRow {
  id: string;
  customer_name: string;
  customer_phone_e164: string;
  registration_number: string;
  vehicle_model: string;
  vehicle_type: string;
}

export interface AppointmentRow {
  id: string;
  customer_name: string;
  customer_phone_e164: string;
  service_id: string | null;
  service_name: string;
  staff_employee_id: string | null;
  staff_name: string | null;
  scheduled_at: string;
  status: string;
}

export interface ServiceRecordRow {
  id: string;
  service_name: string;
  customer_name: string;
  customer_phone_e164: string;
  vehicle_registration: string | null;
  staff_name: string | null;
  service_price: number;
  payment_method: string;
  feedback_rating: number | null;
  performed_at: string;
}

export interface ConsumableRow {
  id: string;
  item_name: string;
  unit: string;
  quantity: number;
  purchase_cost: number;
  purchased_at: string;
}

export interface StaffMemberOption {
  id: string;
  full_name: string;
  role_title: string;
}

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function ServicesPanel({
  categorySlug,
  isOwner,
  initialCatalogue,
  initialVehicles,
  initialAppointments,
  initialRecords,
  initialConsumables,
  initialOrderBookings = [],
  staff,
  initialAnalytics,
  migrationMissing = false,
}: {
  categorySlug: string | null;
  isOwner: boolean;
  initialCatalogue: ServiceCatalogueItem[];
  initialVehicles: VehicleRow[];
  initialAppointments: AppointmentRow[];
  initialRecords: ServiceRecordRow[];
  initialConsumables: ConsumableRow[];
  initialOrderBookings?: CustomerOrderBooking[];
  staff: StaffMemberOption[];
  initialAnalytics: ServiceAnalyticsSummary;
  migrationMissing?: boolean;
}) {
  const router = useRouter();
  const isCarWash = categorySlug === "car_wash";
  const isRetailOrGeneral =
    categorySlug !== "salon" && categorySlug !== "car_wash";

  const [catalogue, setCatalogue] =
    useState<ServiceCatalogueItem[]>(initialCatalogue);
  const [vehicles, setVehicles] = useState<VehicleRow[]>(initialVehicles);
  const [appointments, setAppointments] =
    useState<AppointmentRow[]>(initialAppointments);
  const [records, setRecords] = useState<ServiceRecordRow[]>(initialRecords);
  const [consumables, setConsumables] =
    useState<ConsumableRow[]>(initialConsumables);
  const [orderBookings, setOrderBookings] =
    useState<CustomerOrderBooking[]>(initialOrderBookings);
  const [analytics, setAnalytics] =
    useState<ServiceAnalyticsSummary>(initialAnalytics);

  const [tab, setTab] = useState<
    "complete" | "appointments" | "orders" | "vehicles" | "catalogue" | "staff"
  >(
    isRetailOrGeneral && initialOrderBookings.length > 0
      ? "orders"
      : isCarWash
        ? "complete"
        : "appointments"
  );

  // Record Completion State
  const [recServiceId, setRecServiceId] = useState(
    initialCatalogue[0]?.id ?? ""
  );
  const [recServiceName, setRecServiceName] = useState(
    initialCatalogue[0]?.name ?? (isCarWash ? "Basic Car Wash" : "Haircut")
  );
  const [recPrice, setRecPrice] = useState(
    String(initialCatalogue[0]?.price ?? (isCarWash ? 300 : 200))
  );
  const [recConsCost, setRecConsCost] = useState(
    String(initialCatalogue[0]?.consumable_cost ?? 20)
  );
  const [recCustName, setRecCustName] = useState("");
  const [recCustPhone, setRecCustPhone] = useState("");
  const [recVehicleId, setRecVehicleId] = useState("");
  const [recVehicleReg, setRecVehicleReg] = useState("");
  const [recStaffId, setRecStaffId] = useState(staff[0]?.id ?? "");
  const [recPaymentMethod, setRecPaymentMethod] = useState<
    "upi" | "cash" | "card"
  >("upi");
  const [recRating, setRecRating] = useState("");

  // Service Catalogue Form
  const [svcName, setSvcName] = useState("");
  const [svcCategory, setSvcCategory] = useState(
    isCarWash ? "Wash" : "Hair & Grooming"
  );
  const [svcVehicleType, setSvcVehicleType] = useState("All");
  const [svcDuration, setSvcDuration] = useState("30");
  const [svcPrice, setSvcPrice] = useState("");
  const [svcConsumableCost, setSvcConsumableCost] = useState("0");

  // Vehicle Registration Form
  const [vehCustName, setVehCustName] = useState("");
  const [vehCustPhone, setVehCustPhone] = useState("");
  const [vehReg, setVehReg] = useState("");
  const [vehModel, setVehModel] = useState("");
  const [vehType, setVehType] = useState<
    "Hatchback" | "Sedan" | "SUV" | "Two-Wheeler" | "Commercial"
  >("Hatchback");

  // Appointment Form
  const [apptCustName, setApptCustName] = useState("");
  const [apptCustPhone, setApptCustPhone] = useState("");
  const [apptServiceId, setApptServiceId] = useState(
    initialCatalogue[0]?.id ?? ""
  );
  const [apptServiceName, setApptServiceName] = useState(
    initialCatalogue[0]?.name ?? "Haircut"
  );
  const [apptStaffId, setApptStaffId] = useState(staff[0]?.id ?? "");
  const [apptTime, setApptTime] = useState("");

  // Consumable Form
  const [consName, setConsName] = useState("");
  const [consUnit, setConsUnit] = useState("L");
  const [consQty, setConsQty] = useState("1");
  const [consCost, setConsCost] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function refreshAll() {
    const res = await fetch("/api/services/catalogue");
    if (res.ok) {
      const data = (await res.json()) as {
        catalogue?: ServiceCatalogueItem[];
        vehicles?: VehicleRow[];
        appointments?: AppointmentRow[];
        records?: ServiceRecordRow[];
        consumables?: ConsumableRow[];
        analytics?: ServiceAnalyticsSummary;
      };
      if (data.catalogue) setCatalogue(data.catalogue);
      if (data.vehicles) setVehicles(data.vehicles);
      if (data.appointments) setAppointments(data.appointments);
      if (data.records) setRecords(data.records);
      if (data.consumables) setConsumables(data.consumables);
      if (data.analytics) setAnalytics(data.analytics);
    }
    const orderRes = await fetch("/api/services/order-bookings");
    if (orderRes.ok) {
      const orderJson = (await orderRes.json()) as {
        orderBookings?: CustomerOrderBooking[];
      };
      if (orderJson.orderBookings) setOrderBookings(orderJson.orderBookings);
    }
    router.refresh();
  }

  async function updateCustomerOrderStatus(
    bookingId: string,
    status: OrderBookingStatus
  ) {
    setError(null);
    setMessage(null);
    const res = await fetch("/api/services/order-bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookingId, status }),
    });
    if (!res.ok) {
      const j = (await res.json()) as { error?: string };
      setError(j.error ?? "Failed to update order booking.");
      return;
    }
    setMessage(`Order booking updated to ${status}.`);
    await refreshAll();
  }

  function handleSelectServiceForRecord(serviceId: string) {
    setRecServiceId(serviceId);
    const found = catalogue.find((c) => c.id === serviceId);
    if (found) {
      setRecServiceName(found.name);
      setRecPrice(String(found.price));
      setRecConsCost(String(found.consumable_cost));
    }
  }

  function handleSelectVehicleForRecord(vehicleId: string) {
    setRecVehicleId(vehicleId);
    const v = vehicles.find((item) => item.id === vehicleId);
    if (v) {
      setRecVehicleReg(v.registration_number);
      setRecCustName(v.customer_name);
      setRecCustPhone(v.customer_phone_e164);
    }
  }

  async function handleCompleteService(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);

    const selectedStaff = staff.find((s) => s.id === recStaffId);

    try {
      const res = await fetch("/api/services/records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId: recServiceId || null,
          serviceName: recServiceName,
          customerName: recCustName,
          customerPhone: recCustPhone,
          vehicleId: recVehicleId || null,
          vehicleRegistration: recVehicleReg,
          staffEmployeeId: recStaffId || null,
          staffName: selectedStaff?.full_name ?? "",
          servicePrice: Number(recPrice) || 0,
          consumableCost: Number(recConsCost) || 0,
          paymentMethod: recPaymentMethod,
          feedbackRating: recRating ? Number(recRating) : null,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        billNumber?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Failed to record completed service.");
        return;
      }

      setRecCustName("");
      setRecCustPhone("");
      setRecVehicleReg("");
      setRecVehicleId("");
      setRecRating("");
      setMessage(
        `Service completed & bill ${data.billNumber} created (loyalty credited automatically).`
      );
      await refreshAll();
    } catch {
      setError("Network error recording service.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddCatalogue(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      const res = await fetch("/api/services/catalogue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: svcName,
          category: svcCategory,
          vehicleType: isCarWash ? svcVehicleType : "",
          durationMinutes: Number(svcDuration) || 30,
          price: Number(svcPrice) || 0,
          consumableCost: Number(svcConsumableCost) || 0,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to add service.");
        return;
      }
      setSvcName("");
      setSvcPrice("");
      setMessage("Service added to catalogue.");
      await refreshAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleAddVehicle(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      const res = await fetch("/api/services/vehicles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: vehCustName,
          customerPhone: vehCustPhone,
          registrationNumber: vehReg,
          vehicleModel: vehModel,
          vehicleType: vehType,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to register vehicle.");
        return;
      }
      setVehCustName("");
      setVehCustPhone("");
      setVehReg("");
      setVehModel("");
      setMessage("Vehicle registered and linked to customer CRM.");
      await refreshAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateAppointment(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);

    const selectedStaff = staff.find((s) => s.id === apptStaffId);

    try {
      const res = await fetch("/api/services/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: apptCustName,
          customerPhone: apptCustPhone,
          serviceId: apptServiceId || null,
          serviceName: apptServiceName,
          staffEmployeeId: apptStaffId || null,
          staffName: selectedStaff?.full_name ?? "",
          scheduledAt: apptTime,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to book appointment.");
        return;
      }
      setApptCustName("");
      setApptCustPhone("");
      setMessage("Appointment booked.");
      await refreshAll();
    } finally {
      setBusy(false);
    }
  }

  async function updateAppointmentStatus(
    appointmentId: string,
    status: "in_progress" | "completed" | "cancelled"
  ) {
    await fetch("/api/services/appointments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ appointmentId, status }),
    });
    await refreshAll();
  }

  async function handleAddConsumable(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      const res = await fetch("/api/services/consumables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemName: consName,
          unit: consUnit,
          quantity: Number(consQty) || 1,
          purchaseCost: Number(consCost) || 0,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to log consumable.");
        return;
      }
      setConsName("");
      setConsCost("");
      setMessage("Consumable expense logged.");
      await refreshAll();
    } finally {
      setBusy(false);
    }
  }

  if (migrationMissing) {
    return (
      <Card className="border-amber-200 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/30">
        <CardContent className="pt-6 pb-6 text-sm text-amber-900 dark:text-amber-200">
          Phase 8 service tables are not installed yet. Run{" "}
          <code>supabase/migrations/0008_phase8_salon_carwash.sql</code> in your
          Supabase SQL Editor.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Analytics Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              {isCarWash ? "Washes Completed" : "Services Completed"}
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {analytics.totalServicesCompleted}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Service Revenue
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {formatInr(analytics.totalServiceRevenue)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              {isCarWash ? "Registered Vehicles" : "Appointments Today"}
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {isCarWash ? vehicles.length : analytics.appointmentsToday}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {analytics.pendingAppointments} upcoming bookings
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Customer Rating / Consumables
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {analytics.averageRating !== null
                ? `${analytics.averageRating} ★`
                : "No ratings"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Consumables: {formatInr(analytics.totalConsumablesPurchased)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={tab === "complete" ? "primary" : "outline"}
          onClick={() => setTab("complete")}
        >
          {isCarWash ? (
            <Car className="h-4 w-4" />
          ) : (
            <Scissors className="h-4 w-4" />
          )}
          {isCarWash ? "Record Wash & Bill" : "Record Service & Bill"}
        </Button>
        <Button
          size="sm"
          variant={tab === "appointments" ? "primary" : "outline"}
          onClick={() => setTab("appointments")}
        >
          <Calendar className="h-4 w-4" />
          Appointments ({appointments.length})
        </Button>
        <Button
          size="sm"
          variant={tab === "orders" ? "primary" : "outline"}
          onClick={() => setTab("orders")}
        >
          <Package className="h-4 w-4" />
          Order Bookings ({orderBookings.length})
        </Button>
        <Button
          size="sm"
          variant={tab === "vehicles" ? "primary" : "outline"}
          onClick={() => setTab("vehicles")}
        >
          <Car className="h-4 w-4" />
          Vehicles ({vehicles.length})
        </Button>
        <Button
          size="sm"
          variant={tab === "catalogue" ? "primary" : "outline"}
          onClick={() => setTab("catalogue")}
        >
          Service Catalogue ({catalogue.length})
        </Button>
        {isOwner && (
          <Button
            size="sm"
            variant={tab === "staff" ? "primary" : "outline"}
            onClick={() => setTab("staff")}
          >
            Staff Revenue & Consumables
          </Button>
        )}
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

      {/* TAB 1: RECORD WASH / SERVICE COMPLETION */}
      {tab === "complete" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <h2 className="font-semibold">
                {isCarWash
                  ? "Complete Car Wash & Bill"
                  : "Complete Salon Service & Bill"}
              </h2>
              <p className="text-xs text-slate-500">
                Records staff credit, updates CRM visits, generates a bill, and
                credits loyalty automatically
              </p>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCompleteService} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  {catalogue.length > 0 && (
                    <select
                      value={recServiceId}
                      onChange={(e) =>
                        handleSelectServiceForRecord(e.target.value)
                      }
                      className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="">Custom Service</option>
                      {catalogue.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} (₹{c.price})
                        </option>
                      ))}
                    </select>
                  )}
                  <Input
                    placeholder="Service name"
                    value={recServiceName}
                    onChange={(e) => setRecServiceName(e.target.value)}
                    required
                  />
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Service Price ₹"
                    value={recPrice}
                    onChange={(e) => setRecPrice(e.target.value)}
                    required
                  />
                </div>

                {isCarWash && vehicles.length > 0 && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <select
                      value={recVehicleId}
                      onChange={(e) =>
                        handleSelectVehicleForRecord(e.target.value)
                      }
                      className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="">Select Registered Vehicle (optional)</option>
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.registration_number} · {v.vehicle_model} (
                          {v.customer_name})
                        </option>
                      ))}
                    </select>
                    <Input
                      placeholder="Vehicle Reg No (e.g. TS09AB1234)"
                      value={recVehicleReg}
                      onChange={(e) =>
                        setRecVehicleReg(e.target.value.toUpperCase())
                      }
                    />
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-4">
                  <Input
                    placeholder="Customer name"
                    value={recCustName}
                    onChange={(e) => setRecCustName(e.target.value)}
                    required
                  />
                  <Input
                    placeholder="Customer 10-digit mobile"
                    value={recCustPhone}
                    onChange={(e) => setRecCustPhone(e.target.value)}
                    required
                  />
                  <select
                    value={recStaffId}
                    onChange={(e) => setRecStaffId(e.target.value)}
                    className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="">Assign Staff (optional)</option>
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.role_title})
                      </option>
                    ))}
                  </select>
                  <select
                    value={recPaymentMethod}
                    onChange={(e) =>
                      setRecPaymentMethod(
                        e.target.value as typeof recPaymentMethod
                      )
                    }
                    className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                    <option value="card">Card</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={recRating}
                    onChange={(e) => setRecRating(e.target.value)}
                    className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="">Customer Feedback (optional)</option>
                    <option value="5">5 ★ Excellent</option>
                    <option value="4">4 ★ Good</option>
                    <option value="3">3 ★ Average</option>
                    <option value="2">2 ★ Fair</option>
                    <option value="1">1 ★ Poor</option>
                  </select>
                  <Button type="submit" disabled={busy}>
                    {busy ? "Recording..." : "Complete & Generate Bill"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Recent Service / Wash History */}
          <Card>
            <CardHeader>
              <h2 className="font-semibold">
                Recent {isCarWash ? "Wash History" : "Service History"} (
                {records.length})
              </h2>
            </CardHeader>
            <CardContent className="space-y-2">
              {records.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No completed services recorded yet.
                </p>
              ) : (
                records.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold">
                          {r.service_name}
                        </span>
                        {r.vehicle_registration && (
                          <Badge variant="info">{r.vehicle_registration}</Badge>
                        )}
                        {r.feedback_rating && (
                          <Badge variant="success">
                            <Star className="h-3 w-3" /> {r.feedback_rating}
                          </Badge>
                        )}
                      </div>
                      <p className="text-slate-500">
                        {r.customer_name} ({r.customer_phone_e164}) · Staff:{" "}
                        {r.staff_name || "Unassigned"} ·{" "}
                        {new Date(r.performed_at).toLocaleString()}
                      </p>
                    </div>
                    <span className="text-sm font-bold">
                      {formatInr(r.service_price)}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: APPOINTMENTS */}
      {tab === "appointments" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <h2 className="font-semibold">Book Appointment</h2>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleCreateAppointment}
                className="grid gap-3 sm:grid-cols-3"
              >
                <Input
                  placeholder="Customer name"
                  value={apptCustName}
                  onChange={(e) => setApptCustName(e.target.value)}
                  required
                />
                <Input
                  placeholder="10-digit mobile"
                  value={apptCustPhone}
                  onChange={(e) => setApptCustPhone(e.target.value)}
                  required
                />
                {catalogue.length > 0 ? (
                  <select
                    value={apptServiceId}
                    onChange={(e) => {
                      setApptServiceId(e.target.value);
                      const found = catalogue.find(
                        (c) => c.id === e.target.value
                      );
                      if (found) setApptServiceName(found.name);
                    }}
                    className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    {catalogue.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (₹{c.price})
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    placeholder="Service name"
                    value={apptServiceName}
                    onChange={(e) => setApptServiceName(e.target.value)}
                    required
                  />
                )}
                <select
                  value={apptStaffId}
                  onChange={(e) => setApptStaffId(e.target.value)}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="">Any Staff</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name}
                    </option>
                  ))}
                </select>
                <Input
                  type="datetime-local"
                  value={apptTime}
                  onChange={(e) => setApptTime(e.target.value)}
                  required
                />
                <Button type="submit" disabled={busy}>
                  <Plus className="h-4 w-4" />
                  Book Appointment
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="font-semibold">Appointment Queue</h2>
            </CardHeader>
            <CardContent className="space-y-2">
              {appointments.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No appointments scheduled yet.
                </p>
              ) : (
                appointments.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold">
                          {a.customer_name} · {a.service_name}
                        </span>
                        <Badge
                          variant={
                            a.status === "completed"
                              ? "success"
                              : a.status === "cancelled"
                                ? "danger"
                                : "info"
                          }
                        >
                          {a.status}
                        </Badge>
                      </div>
                      <p className="text-slate-500">
                        {a.customer_phone_e164} ·{" "}
                        {new Date(a.scheduled_at).toLocaleString()} · Staff:{" "}
                        {a.staff_name || "Any"}
                      </p>
                    </div>
                    {(a.status === "scheduled" ||
                      a.status === "in_progress") && (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setRecCustName(a.customer_name);
                            setRecCustPhone(a.customer_phone_e164);
                            setRecServiceName(a.service_name);
                            if (a.service_id) {
                              handleSelectServiceForRecord(a.service_id);
                            }
                            setTab("complete");
                          }}
                        >
                          Complete & Bill
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            updateAppointmentStatus(a.id, "cancelled")
                          }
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
        </div>
      )}

      {/* TAB 3: VEHICLES */}
      {tab === "vehicles" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <h2 className="font-semibold">Register Customer Vehicle</h2>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleAddVehicle}
                className="grid gap-3 sm:grid-cols-3"
              >
                <Input
                  placeholder="Vehicle Reg No (TS09AB1234)"
                  value={vehReg}
                  onChange={(e) => setVehReg(e.target.value.toUpperCase())}
                  required
                />
                <Input
                  placeholder="Model (e.g. Swift VXi)"
                  value={vehModel}
                  onChange={(e) => setVehModel(e.target.value)}
                  required
                />
                <select
                  value={vehType}
                  onChange={(e) => setVehType(e.target.value as typeof vehType)}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="Hatchback">Hatchback</option>
                  <option value="Sedan">Sedan</option>
                  <option value="SUV">SUV</option>
                  <option value="Two-Wheeler">Two-Wheeler</option>
                  <option value="Commercial">Commercial</option>
                </select>
                <Input
                  placeholder="Owner name"
                  value={vehCustName}
                  onChange={(e) => setVehCustName(e.target.value)}
                  required
                />
                <Input
                  placeholder="10-digit mobile"
                  value={vehCustPhone}
                  onChange={(e) => setVehCustPhone(e.target.value)}
                  required
                />
                <Button type="submit" disabled={busy}>
                  <Plus className="h-4 w-4" />
                  Register Vehicle
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="font-semibold">Registered Vehicles</h2>
            </CardHeader>
            <CardContent className="space-y-2">
              {vehicles.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No vehicles registered yet.
                </p>
              ) : (
                vehicles.map((v) => (
                  <div
                    key={v.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold">
                          {v.registration_number}
                        </span>
                        <Badge variant="default">{v.vehicle_type}</Badge>
                      </div>
                      <p className="text-slate-500">
                        {v.vehicle_model} · {v.customer_name} (
                        {v.customer_phone_e164})
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        handleSelectVehicleForRecord(v.id);
                        setTab("complete");
                      }}
                    >
                      Wash & Bill
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: SERVICE CATALOGUE */}
      {tab === "catalogue" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <h2 className="font-semibold">Add Service / Package</h2>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleAddCatalogue}
                className="grid gap-3 sm:grid-cols-6"
              >
                <Input
                  placeholder="Service name (e.g. Foam Wash)"
                  value={svcName}
                  onChange={(e) => setSvcName(e.target.value)}
                  className="sm:col-span-2"
                  required
                />
                <Input
                  placeholder="Category"
                  value={svcCategory}
                  onChange={(e) => setSvcCategory(e.target.value)}
                />
                {isCarWash && (
                  <Input
                    placeholder="Vehicle type"
                    value={svcVehicleType}
                    onChange={(e) => setSvcVehicleType(e.target.value)}
                  />
                )}
                <Input
                  type="number"
                  min="5"
                  placeholder="Minutes"
                  value={svcDuration}
                  onChange={(e) => setSvcDuration(e.target.value)}
                />
                <Input
                  type="number"
                  min="0"
                  placeholder="Price ₹"
                  value={svcPrice}
                  onChange={(e) => setSvcPrice(e.target.value)}
                  required
                />
                <Input
                  type="number"
                  min="0"
                  placeholder="Consumable cost ₹"
                  value={svcConsumableCost}
                  onChange={(e) => setSvcConsumableCost(e.target.value)}
                />
                <Button type="submit" disabled={busy}>
                  <Plus className="h-4 w-4" />
                  Add
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="font-semibold">Service Price List</h2>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {catalogue.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800"
                >
                  <div>
                    <p className="font-semibold">{c.name}</p>
                    <p className="text-xs text-slate-500">
                      {c.category} · {c.duration_minutes} min
                    </p>
                  </div>
                  <span className="font-bold text-indigo-600">
                    {formatInr(c.price)}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 5: STAFF REVENUE & CONSUMABLES */}
      {tab === "staff" && isOwner && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <h2 className="font-semibold">Staff-Wise Service Revenue</h2>
            </CardHeader>
            <CardContent className="space-y-2">
              {analytics.staffLeaderboard.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No staff service revenue recorded yet.
                </p>
              ) : (
                analytics.staffLeaderboard.map((row) => (
                  <div
                    key={row.staffName}
                    className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-950"
                  >
                    <span>
                      <strong>{row.staffName}</strong> ({row.servicesCount}{" "}
                      services)
                    </span>
                    <span className="font-bold">{formatInr(row.revenue)}</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="font-semibold">
                Service Consumables (Shampoo, Wax, Chemicals)
              </h2>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                onSubmit={handleAddConsumable}
                className="grid gap-2 sm:grid-cols-4"
              >
                <Input
                  placeholder="Item (e.g. Shampoo 5L)"
                  value={consName}
                  onChange={(e) => setConsName(e.target.value)}
                  className="sm:col-span-2"
                  required
                />
                <Input
                  type="number"
                  min="0.1"
                  step="0.1"
                  placeholder="Qty"
                  value={consQty}
                  onChange={(e) => setConsQty(e.target.value)}
                />
                <Input
                  type="number"
                  min="0"
                  placeholder="Cost ₹"
                  value={consCost}
                  onChange={(e) => setConsCost(e.target.value)}
                  required
                />
                <Input
                  placeholder="Unit (L / pack)"
                  value={consUnit}
                  onChange={(e) => setConsUnit(e.target.value)}
                />
                <Button type="submit" disabled={busy}>
                  Log Purchase
                </Button>
              </form>

              <div className="space-y-1.5 text-xs">
                {consumables.map((c) => (
                  <div
                    key={c.id}
                    className="flex justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                  >
                    <span>
                      {c.item_name} ({c.quantity} {c.unit}) · {c.purchased_at}
                    </span>
                    <span className="font-semibold">
                      {formatInr(c.purchase_cost)}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* CUSTOMER ORDER BOOKING REQUESTS TAB */}
      {tab === "orders" && (
        <Card>
          <CardHeader>
            <h2 className="font-semibold">
              Customer Product Order Bookings ({orderBookings.length})
            </h2>
            <p className="text-xs text-slate-500">
              Confirm pickup or delivery orders placed by customers from their
              LocalLoop Customer Dashboard
            </p>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {orderBookings.length === 0 ? (
              <p className="text-slate-500">
                No customer order booking requests yet.
              </p>
            ) : (
              orderBookings.map((b) => (
                <div
                  key={b.id}
                  className="space-y-2 rounded-xl border border-slate-200 p-3.5 dark:border-purple-500/25"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold">
                        {b.bookingCode} · {b.customerName} ({b.customerPhone})
                      </p>
                      <p className="text-slate-500">
                        {b.fulfillmentType.toUpperCase()} · Preferred:{" "}
                        {new Date(b.preferredAt).toLocaleString()}
                      </p>
                    </div>
                    <Badge
                      variant={
                        b.status === "completed" || b.status === "ready"
                          ? "success"
                          : b.status === "cancelled"
                            ? "danger"
                            : "warning"
                      }
                    >
                      {b.status}
                    </Badge>
                  </div>

                  <p className="font-medium">
                    Items:{" "}
                    {b.items
                      .map((i) => `${i.productName} × ${i.qty}`)
                      .join(", ")}
                    {b.totalEstimatedAmount > 0
                      ? ` · Est. ${formatInr(b.totalEstimatedAmount)}`
                      : ""}
                  </p>
                  {b.deliveryAddress && (
                    <p className="text-slate-500">
                      Address: {b.deliveryAddress}
                    </p>
                  )}
                  {b.notes && (
                    <p className="text-slate-500">Customer Note: {b.notes}</p>
                  )}

                  {b.status !== "completed" && b.status !== "cancelled" && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {b.status === "pending" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            void updateCustomerOrderStatus(b.id, "confirmed")
                          }
                        >
                          Confirm Order
                        </Button>
                      )}
                      {(b.status === "pending" || b.status === "confirmed") && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            void updateCustomerOrderStatus(b.id, "ready")
                          }
                        >
                          Mark Ready
                        </Button>
                      )}
                      <Button
                        size="sm"
                        onClick={() =>
                          void updateCustomerOrderStatus(b.id, "completed")
                        }
                      >
                        Mark Completed
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          void updateCustomerOrderStatus(b.id, "cancelled")
                        }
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
      )}
    </div>
  );
}
