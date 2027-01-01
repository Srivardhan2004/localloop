import Link from "next/link";
import { Lock } from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import {
  ServicesPanel,
  type AppointmentRow,
  type ServiceCatalogueItem,
  type ServiceRecordRow,
  type StaffMemberOption,
  type VehicleRow,
} from "@/components/services/services-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/rbac";
import { listOrderBookingsForBusiness } from "@/lib/bookings/order-bookings";
import { getPermittedEmployeeTiles } from "@/lib/business/categories";
import { computeServiceAnalytics } from "@/lib/services/metrics";
import { createAdminClient } from "@/lib/supabase/admin";

export const instant = false;

export default async function EmployeeServicesPage() {
  const user = await requireRole("business_employee");
  const assignment = user.employeeAssignments[0] ?? null;

  const permittedTiles = assignment
    ? getPermittedEmployeeTiles(assignment.permissions, assignment.category_slug)
    : [];

  const navItems = [
    { label: "Overview", href: "/employee" },
    ...permittedTiles.map((t) => ({
      label: t.title,
      href: t.href ?? "/employee",
      phaseNote: t.phaseNote,
    })),
  ];

  if (
    !assignment ||
    assignment.status !== "active" ||
    !assignment.permissions?.can_manage_appointments
  ) {
    return (
      <DashboardShell
        role="business_employee"
        userName={user.fullName}
        userEmail={user.email}
        portalLabel="Staff Portal"
        title="Service Queue Restricted"
        subtitle="Permission check"
        navItems={navItems}
      >
        <Card>
          <CardContent className="flex items-center justify-between gap-4 pt-6 pb-6 text-sm">
            <div className="flex items-center gap-2.5">
              <Lock className="h-5 w-5 text-rose-600" />
              <span>
                You do not have the <code>can_manage_appointments</code>{" "}
                permission enabled for this business.
              </span>
            </div>
            <Link href="/employee">
              <Button variant="outline" size="sm">
                Back to overview
              </Button>
            </Link>
          </CardContent>
        </Card>
      </DashboardShell>
    );
  }

  const admin = createAdminClient();

  const [catRes, vehRes, apptRes, recRes, staffRes, orderBookings] =
    await Promise.all([
      admin
        .from("service_catalogue")
        .select("*")
        .eq("business_id", assignment.business_id)
        .eq("is_active", true)
        .order("name", { ascending: true }),
      admin
        .from("vehicles")
        .select("*")
        .eq("business_id", assignment.business_id)
        .order("created_at", { ascending: false })
        .limit(100),
      admin
        .from("appointments")
        .select("*")
        .eq("business_id", assignment.business_id)
        .order("scheduled_at", { ascending: true })
        .limit(50),
      admin
        .from("service_records")
        .select("*")
        .eq("business_id", assignment.business_id)
        .order("performed_at", { ascending: false })
        .limit(30),
      admin
        .from("business_employees")
        .select(
          "id, role_title, user_profiles!business_employees_user_id_fkey(full_name)"
        )
        .eq("business_id", assignment.business_id)
        .eq("status", "active"),
      listOrderBookingsForBusiness(assignment.business_id),
    ]);

  const staff: StaffMemberOption[] = (staffRes.data ?? []).map((e) => {
    const prof = Array.isArray(e.user_profiles)
      ? e.user_profiles[0]
      : e.user_profiles;
    return {
      id: e.id,
      full_name: prof?.full_name ?? "Staff",
      role_title: e.role_title,
    };
  });

  const analytics = computeServiceAnalytics({
    records: (recRes.data ?? []).map((r) => ({
      staff_name: r.staff_name,
      service_price: Number(r.service_price) || 0,
      consumable_cost: 0,
      feedback_rating: r.feedback_rating,
      performed_at: r.performed_at,
    })),
    appointments: (apptRes.data ?? []).map((a) => ({
      scheduled_at: a.scheduled_at,
      status: a.status,
    })),
    consumables: [],
  });

  return (
    <DashboardShell
      role="business_employee"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={assignment.category_name ?? "Staff Portal"}
      title={`${assignment.business_name} · Services & Queue`}
      subtitle="Manage appointments, register vehicles, and complete service records"
      navItems={navItems}
    >
      <ServicesPanel
        categorySlug={assignment.category_slug}
        isOwner={false}
        initialCatalogue={(catRes.data ?? []) as ServiceCatalogueItem[]}
        initialVehicles={(vehRes.data ?? []) as VehicleRow[]}
        initialAppointments={(apptRes.data ?? []) as AppointmentRow[]}
        initialRecords={(recRes.data ?? []) as ServiceRecordRow[]}
        initialConsumables={[]}
        initialOrderBookings={orderBookings}
        staff={staff}
        initialAnalytics={analytics}
        migrationMissing={Boolean(catRes.error)}
      />
    </DashboardShell>
  );
}
