import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getTodayIsoDate } from "@/lib/inventory/metrics";
import { creditLoyaltyForCard } from "@/lib/loyalty/service";
import { getServiceActorContext } from "@/lib/services/access";
import { createAdminClient } from "@/lib/supabase/admin";
import { recordServiceCompletionSchema } from "@/lib/validators/phase8";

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

  const parsed = recordServiceCompletionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid service record." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const admin = createAdminClient();
  const nowIso = new Date().toISOString();
  const todayIso = getTodayIsoDate();

  // 1. Upsert customer_business_links & increment visits/spend
  let customerLinkId: string | null = null;
  const { data: existingLink } = await admin
    .from("customer_business_links")
    .select("id, total_visits, total_spent")
    .eq("business_id", access.actor.businessId)
    .eq("phone_e164", d.customerPhone)
    .maybeSingle();

  if (existingLink) {
    customerLinkId = existingLink.id;
    await admin
      .from("customer_business_links")
      .update({
        total_visits: (Number(existingLink.total_visits) || 0) + 1,
        total_spent:
          Math.round(
            ((Number(existingLink.total_spent) || 0) + d.servicePrice) * 100
          ) / 100,
        last_visit_at: nowIso,
      })
      .eq("id", existingLink.id);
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
        total_visits: 1,
        total_spent: d.servicePrice,
        first_visit_at: nowIso,
        last_visit_at: nowIso,
        marketing_consent: false,
      })
      .select("id")
      .single();

    customerLinkId = createdLink?.id ?? null;
  }

  // 2. Record a corresponding sale bill so revenue & profit reports stay unified
  const billNumber = `LL-SVC-${todayIso.replace(/-/g, "")}-${crypto
    .randomBytes(2)
    .toString("hex")
    .toUpperCase()}`;

  const { data: sale, error: saleErr } = await admin
    .from("sales")
    .insert({
      business_id: access.actor.businessId,
      bill_number: billNumber,
      idempotency_key: crypto.randomUUID(),
      customer_name: d.customerName,
      customer_phone_e164: d.customerPhone,
      customer_link_id: customerLinkId,
      subtotal_amount: d.servicePrice,
      discount_amount: 0,
      tax_amount: 0,
      total_amount: d.servicePrice,
      cogs_amount: d.consumableCost,
      payment_method: d.paymentMethod,
      payment_status: "paid",
      cashier_user_id: access.actor.userId,
      sold_at: nowIso,
    })
    .select("id")
    .single();

  if (saleErr || !sale) {
    return NextResponse.json(
      { error: saleErr?.message ?? "Failed to create service bill." },
      { status: 500 }
    );
  }

  await admin.from("sale_items").insert({
    business_id: access.actor.businessId,
    sale_id: sale.id,
    item_type: "service",
    item_name: d.vehicleRegistration
      ? `${d.serviceName} (${d.vehicleRegistration})`
      : d.serviceName,
    unit: "service",
    quantity: 1,
    unit_price: d.servicePrice,
    unit_cost: d.consumableCost,
    line_total: d.servicePrice,
  });

  await admin.from("payments").insert({
    business_id: access.actor.businessId,
    sale_id: sale.id,
    amount: d.servicePrice,
    payment_method: d.paymentMethod,
    received_by: access.actor.userId,
  });

  // 3. Insert service record
  const { data: record, error: recErr } = await admin
    .from("service_records")
    .insert({
      business_id: access.actor.businessId,
      service_id: d.serviceId ?? null,
      service_name: d.serviceName,
      customer_link_id: customerLinkId,
      customer_name: d.customerName,
      customer_phone_e164: d.customerPhone,
      vehicle_id: d.vehicleId ?? null,
      vehicle_registration: d.vehicleRegistration || null,
      staff_employee_id: d.staffEmployeeId ?? null,
      staff_name: d.staffName || null,
      sale_id: sale.id,
      service_price: d.servicePrice,
      consumable_cost: d.consumableCost,
      payment_method: d.paymentMethod,
      feedback_rating: d.feedbackRating ?? null,
      feedback_notes: d.feedbackNotes || null,
      performed_at: nowIso,
    })
    .select("*")
    .single();

  if (recErr || !record) {
    return NextResponse.json(
      { error: recErr?.message ?? "Failed to save service record." },
      { status: 500 }
    );
  }

  // 4. Mark appointment completed if linked
  if (d.appointmentId) {
    await admin
      .from("appointments")
      .update({ status: "completed" })
      .eq("id", d.appointmentId)
      .eq("business_id", access.actor.businessId);
  }

  // 5. Credit loyalty card automatically
  if (customerLinkId) {
    try {
      await creditLoyaltyForCard({
        businessId: access.actor.businessId,
        customerLinkId,
        billAmount: d.servicePrice,
        saleId: sale.id,
        txType: "earn_sale",
        actorUserId: access.actor.userId,
      });
    } catch {
      // Non-blocking if loyalty program not configured
    }
  }

  return NextResponse.json(
    { ok: true, record, billNumber },
    { status: 201 }
  );
}
