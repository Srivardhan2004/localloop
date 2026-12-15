import { NextResponse } from "next/server";
import { getServiceActorContext } from "@/lib/services/access";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { createVehicleSchema } from "@/lib/validators/phase8";

export async function POST(request: Request) {
  const access = await getServiceActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canManageAppointments && !access.actor.canBill) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createVehicleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid vehicle data." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const supabase = await createClient();
  const admin = createAdminClient();

  // Ensure CRM customer link exists for this phone
  let customerLinkId: string | null = null;
  const { data: existingLink } = await admin
    .from("customer_business_links")
    .select("id")
    .eq("business_id", access.actor.businessId)
    .eq("phone_e164", d.customerPhone)
    .maybeSingle();

  if (existingLink) {
    customerLinkId = existingLink.id;
  } else {
    const { data: globalCust } = await admin
      .from("customers")
      .select("id")
      .eq("normalized_phone", d.customerPhone)
      .maybeSingle();

    const { data: createdLink } = await admin
      .from("customer_business_links")
      .insert({
        business_id: access.actor.businessId,
        customer_user_id: globalCust?.id ?? null,
        phone_e164: d.customerPhone,
        full_name: d.customerName,
        marketing_consent: false,
      })
      .select("id")
      .single();
    customerLinkId = createdLink?.id ?? null;
  }

  const { data: vehicle, error } = await supabase
    .from("vehicles")
    .insert({
      business_id: access.actor.businessId,
      customer_link_id: customerLinkId,
      customer_phone_e164: d.customerPhone,
      customer_name: d.customerName,
      registration_number: d.registrationNumber,
      vehicle_model: d.vehicleModel,
      vehicle_type: d.vehicleType,
      notes: d.notes || null,
    })
    .select("*")
    .single();

  if (error || !vehicle) {
    const status = error?.message?.includes("duplicate") ? 409 : 500;
    return NextResponse.json(
      {
        error:
          status === 409
            ? `Vehicle ${d.registrationNumber} is already registered.`
            : (error?.message ?? "Failed to register vehicle."),
      },
      { status }
    );
  }

  return NextResponse.json({ vehicle }, { status: 201 });
}
