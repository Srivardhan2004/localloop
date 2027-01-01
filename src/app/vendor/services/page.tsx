import { DashboardShell } from "@/components/layout/dashboard-shell";
import {
  ServicesPanel,
  type AppointmentRow,
  type ConsumableRow,
  type ServiceCatalogueItem,
  type ServiceRecordRow,
  type StaffMemberOption,
  type VehicleRow,
} from "@/components/services/services-panel";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/rbac";
import { listOrderBookingsForBusiness } from "@/lib/bookings/order-bookings";
import { getCategoryBlueprint } from "@/lib/business/categories";
import { computeServiceAnalytics } from "@/lib/services/metrics";
import { createAdminClient } from "@/lib/supabase/admin";

export const instant = false;

export default async function VendorServicesPage() {
  const user = await requireRole("business_owner");
  const primaryBusiness = user.ownedBusinesses[0] ?? null;

  if (!primaryBusiness) {
    return (
      <DashboardShell
        role="business_owner"
        userName={user.fullName}
        userEmail={user.email}
        title="Services & Operations"
        subtitle="Manage appointments, vehicles, and service records"
        navItems={[{ label: "Overview", href: "/vendor" }]}
      >
        <Card>
          <CardContent className="pt-6 pb-6 text-sm text-slate-600">
            No business profile found.
          </CardContent>
        </Card>
      </DashboardShell>
    );
  }

  const admin = createAdminClient();

  const [catRes, vehRes, apptRes, recRes, consRes, staffRes, orderBookings] =
    await Promise.all([
      admin
        .from("service_catalogue")
        .select("*")
        .eq("business_id", primaryBusiness.id)
        .eq("is_active", true)
        .order("name", { ascending: true }),
      admin
        .from("vehicles")
        .select("*")
        .eq("business_id", primaryBusiness.id)
        .order("created_at", { ascending: false })
        .limit(100),
      admin
        .from("appointments")
        .select("*")
        .eq("business_id", primaryBusiness.id)
        .order("scheduled_at", { ascending: true })
        .limit(50),
      admin
        .from("service_records")
        .select("*")
        .eq("business_id", primaryBusiness.id)
        .order("performed_at", { ascending: false })
        .limit(50),
      admin
        .from("service_consumables")
        .select("*")
        .eq("business_id", primaryBusiness.id)
        .order("purchased_at", { ascending: false })
        .limit(30),
      admin
        .from("business_employees")
        .select(
          "id, role_title, user_profiles!business_employees_user_id_fkey(full_name)"
        )
        .eq("business_id", primaryBusiness.id)
        .eq("status", "active"),
      listOrderBookingsForBusiness(primaryBusiness.id),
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
      consumable_cost: Number(r.consumable_cost) || 0,
      feedback_rating: r.feedback_rating,
      performed_at: r.performed_at,
    })),
    appointments: (apptRes.data ?? []).map((a) => ({
      scheduled_at: a.scheduled_at,
      status: a.status,
    })),
    consumables: (consRes.data ?? []).map((c) => ({
      purchase_cost: Number(c.purchase_cost) || 0,
    })),
  });

  const blueprint = getCategoryBlueprint(primaryBusiness.category_slug);

  return (
    <DashboardShell
      role="business_owner"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={primaryBusiness.category_name ?? "Vendor Workspace"}
      title={`${primaryBusiness.name} — Services, Appointments & Vehicles`}
      subtitle="Manage appointments, vehicle wash history, staff revenue, and service consumables"
      navItems={blueprint.defaultNav}
    >
      <ServicesPanel
        categorySlug={primaryBusiness.category_slug}
        isOwner={true}
        initialCatalogue={(catRes.data ?? []) as ServiceCatalogueItem[]}
        initialVehicles={(vehRes.data ?? []) as VehicleRow[]}
        initialAppointments={(apptRes.data ?? []) as AppointmentRow[]}
        initialRecords={(recRes.data ?? []) as ServiceRecordRow[]}
        initialConsumables={(consRes.data ?? []) as ConsumableRow[]}
        initialOrderBookings={orderBookings}
        staff={staff}
        initialAnalytics={analytics}
        migrationMissing={Boolean(catRes.error)}
      />
    </DashboardShell>
  );
}
