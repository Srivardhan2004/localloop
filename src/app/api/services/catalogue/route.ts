import { NextResponse } from "next/server";
import { getServiceActorContext } from "@/lib/services/access";
import { computeServiceAnalytics } from "@/lib/services/metrics";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { createServiceItemSchema } from "@/lib/validators/phase8";

export async function GET() {
  const access = await getServiceActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canManageAppointments && !access.actor.canBill) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createClient();
  const admin = createAdminClient();

  const [catRes, vehRes, apptRes, recRes, consRes, staffRes] = await Promise.all([
    supabase
      .from("service_catalogue")
      .select("*")
      .eq("business_id", access.actor.businessId)
      .eq("is_active", true)
      .order("category", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("vehicles")
      .select("*")
      .eq("business_id", access.actor.businessId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("appointments")
      .select("*")
      .eq("business_id", access.actor.businessId)
      .order("scheduled_at", { ascending: true })
      .limit(50),
    supabase
      .from("service_records")
      .select("*")
      .eq("business_id", access.actor.businessId)
      .order("performed_at", { ascending: false })
      .limit(50),
    access.actor.isOwner
      ? supabase
          .from("service_consumables")
          .select("*")
          .eq("business_id", access.actor.businessId)
          .order("purchased_at", { ascending: false })
          .limit(30)
      : Promise.resolve({ data: [], error: null }),
    admin
      .from("business_employees")
      .select(
        "id, role_title, status, user_profiles!business_employees_user_id_fkey(full_name)"
      )
      .eq("business_id", access.actor.businessId)
      .eq("status", "active"),
  ]);

  if (catRes.error) {
    return NextResponse.json(
      { error: "Phase 8 service tables are not installed yet.", migrationMissing: true },
      { status: 503 }
    );
  }

  const staff = (staffRes.data ?? []).map((e) => {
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

  return NextResponse.json({
    catalogue: catRes.data ?? [],
    vehicles: vehRes.data ?? [],
    appointments: apptRes.data ?? [],
    records: recRes.data ?? [],
    consumables: consRes.data ?? [],
    staff,
    analytics,
  });
}

export async function POST(request: Request) {
  const access = await getServiceActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.isOwner && !access.actor.canManageAppointments) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createServiceItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid service item." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const supabase = await createClient();

  const { data: item, error } = await supabase
    .from("service_catalogue")
    .insert({
      business_id: access.actor.businessId,
      name: d.name,
      category: d.category,
      vehicle_type: d.vehicleType || null,
      duration_minutes: d.durationMinutes,
      price: d.price,
      consumable_cost: d.consumableCost,
    })
    .select("*")
    .single();

  if (error || !item) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to add service item." },
      { status: 500 }
    );
  }

  return NextResponse.json({ item }, { status: 201 });
}
