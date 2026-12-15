import { NextResponse } from "next/server";
import { getServiceActorContext } from "@/lib/services/access";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  createAppointmentSchema,
  updateAppointmentStatusSchema,
} from "@/lib/validators/phase8";

export async function POST(request: Request) {
  const access = await getServiceActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canManageAppointments) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createAppointmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid appointment." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const supabase = await createClient();
  const admin = createAdminClient();

  const { data: existingLink } = await admin
    .from("customer_business_links")
    .select("id")
    .eq("business_id", access.actor.businessId)
    .eq("phone_e164", d.customerPhone)
    .maybeSingle();

  const { data: appt, error } = await supabase
    .from("appointments")
    .insert({
      business_id: access.actor.businessId,
      customer_link_id: existingLink?.id ?? null,
      customer_name: d.customerName,
      customer_phone_e164: d.customerPhone,
      service_id: d.serviceId ?? null,
      service_name: d.serviceName,
      staff_employee_id: d.staffEmployeeId ?? null,
      staff_name: d.staffName || null,
      scheduled_at: new Date(d.scheduledAt).toISOString(),
      status: "scheduled",
      notes: d.notes || null,
    })
    .select("*")
    .single();

  if (error || !appt) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to schedule appointment." },
      { status: 500 }
    );
  }

  return NextResponse.json({ appointment: appt }, { status: 201 });
}

export async function PATCH(request: Request) {
  const access = await getServiceActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canManageAppointments) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = updateAppointmentStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid status update." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("appointments")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.appointmentId)
    .eq("business_id", access.actor.businessId);

  if (error) {
    return NextResponse.json(
      { error: error.message || "Failed to update appointment." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
