import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import {
  createCustomerOrderBooking,
  listOrderBookingsForCustomer,
  updateOrderBookingStatus,
} from "@/lib/bookings/order-bookings";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  createCustomerOrderBookingSchema,
  createCustomerServiceBookingSchema,
  customerCancelBookingSchema,
} from "@/lib/validators/bookings";

export async function GET() {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "customer")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const admin = createAdminClient();
  const phone = ctx.phoneE164 ?? null;

  const [bizRes, servicesRes, productsRes, orderBookings] = await Promise.all([
    admin
      .from("businesses")
      .select("id, name, city, business_categories(slug, name)")
      .eq("approval_status", "approved")
      .eq("is_active", true)
      .order("name", { ascending: true })
      .limit(30),
    admin
      .from("service_catalogue")
      .select("id, business_id, name, category, duration_minutes, price")
      .eq("is_active", true)
      .order("name", { ascending: true })
      .limit(200),
    admin
      .from("products")
      .select(
        "id, business_id, name, unit, product_variants(id, variant_name, selling_price)"
      )
      .eq("is_active", true)
      .order("name", { ascending: true })
      .limit(250),
    listOrderBookingsForCustomer(ctx.userId, phone),
  ]);

  let appointments: Array<{
    id: string;
    businessId: string;
    businessName: string;
    serviceName: string;
    scheduledAt: string;
    status: string;
    notes: string | null;
    createdAt: string;
  }> = [];

  if (phone) {
    const { data: apptRows } = await admin
      .from("appointments")
      .select("id, business_id, service_name, scheduled_at, status, notes, created_at, businesses(name)")
      .eq("customer_phone_e164", phone)
      .order("scheduled_at", { ascending: false })
      .limit(40);

    appointments = (apptRows ?? []).map((a) => {
      const biz = Array.isArray(a.businesses) ? a.businesses[0] : a.businesses;
      return {
        id: a.id,
        businessId: a.business_id,
        businessName: biz?.name ?? "LocalLoop Business",
        serviceName: a.service_name,
        scheduledAt: a.scheduled_at,
        status: a.status,
        notes: a.notes ?? null,
        createdAt: a.created_at,
      };
    });
  }

  const servicesByBiz = new Map<
    string,
    Array<{ id: string; name: string; category: string; durationMinutes: number; price: number }>
  >();
  for (const s of servicesRes.data ?? []) {
    const arr = servicesByBiz.get(s.business_id) ?? [];
    arr.push({
      id: s.id,
      name: s.name,
      category: s.category,
      durationMinutes: Number(s.duration_minutes) || 30,
      price: Number(s.price) || 0,
    });
    servicesByBiz.set(s.business_id, arr);
  }

  const productsByBiz = new Map<
    string,
    Array<{ id: string; name: string; variantName: string; unit: string; price: number }>
  >();
  for (const p of productsRes.data ?? []) {
    const variants = Array.isArray(p.product_variants) ? p.product_variants : [];
    const firstVar = variants[0];
    const arr = productsByBiz.get(p.business_id) ?? [];
    arr.push({
      id: p.id,
      name: p.name,
      variantName: firstVar?.variant_name ?? "Standard",
      unit: p.unit ?? "pcs",
      price: Number(firstVar?.selling_price) || 0,
    });
    productsByBiz.set(p.business_id, arr);
  }

  const businesses = (bizRes.data ?? []).map((b) => {
    const cat = Array.isArray(b.business_categories)
      ? b.business_categories[0]
      : b.business_categories;
    return {
      id: b.id,
      name: b.name,
      city: b.city,
      categorySlug: cat?.slug ?? null,
      categoryName: cat?.name ?? "Local Business",
      services: servicesByBiz.get(b.id) ?? [],
      products: productsByBiz.get(b.id) ?? [],
    };
  });

  return NextResponse.json({
    businesses,
    appointments,
    orderBookings,
  });
}

export async function POST(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "customer")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: customerRec } = await admin
    .from("customers")
    .select("normalized_phone")
    .eq("id", ctx.userId)
    .maybeSingle();

  const customerPhone = customerRec?.normalized_phone ?? ctx.phoneE164 ?? null;
  if (!customerPhone) {
    return NextResponse.json(
      { error: "Add a verified 10-digit mobile number to book appointments or orders." },
      { status: 400 }
    );
  }

  if (body.bookingType === "service") {
    const parsed = createCustomerServiceBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid appointment request." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const { data: biz } = await admin
      .from("businesses")
      .select("id, name, approval_status, is_active")
      .eq("id", d.businessId)
      .maybeSingle();

    if (!biz || !biz.is_active) {
      return NextResponse.json({ error: "Business not found." }, { status: 404 });
    }

    // Ensure CRM customer link exists for this shop + customer phone
    let customerLinkId: string | null = null;
    const { data: existingLink } = await admin
      .from("customer_business_links")
      .select("id")
      .eq("business_id", biz.id)
      .eq("phone_e164", customerPhone)
      .maybeSingle();

    if (existingLink) {
      customerLinkId = existingLink.id;
    } else {
      const { data: createdLink } = await admin
        .from("customer_business_links")
        .insert({
          business_id: biz.id,
          customer_user_id: ctx.userId,
          phone_e164: customerPhone,
          full_name: ctx.fullName,
          marketing_consent: false,
        })
        .select("id")
        .single();
      customerLinkId = createdLink?.id ?? null;
    }

    const combinedNotes = [
      "[Customer App Booking]",
      d.vehicleRegistration?.trim()
        ? `Vehicle: ${d.vehicleRegistration.trim().toUpperCase()}`
        : null,
      d.notes?.trim() || null,
    ]
      .filter(Boolean)
      .join(" · ");

    const { data: appt, error: apptErr } = await admin
      .from("appointments")
      .insert({
        business_id: biz.id,
        customer_link_id: customerLinkId,
        customer_name: ctx.fullName,
        customer_phone_e164: customerPhone,
        service_id: d.serviceId ?? null,
        service_name: d.serviceName,
        scheduled_at: new Date(d.scheduledAt).toISOString(),
        status: "scheduled",
        notes: combinedNotes,
      })
      .select("id, business_id, service_name, scheduled_at, status, notes, created_at")
      .single();

    if (apptErr || !appt) {
      return NextResponse.json(
        { error: apptErr?.message ?? "Could not book service appointment." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        appointment: {
          id: appt.id,
          businessId: appt.business_id,
          businessName: biz.name,
          serviceName: appt.service_name,
          scheduledAt: appt.scheduled_at,
          status: appt.status,
          notes: appt.notes ?? null,
          createdAt: appt.created_at,
        },
      },
      { status: 201 }
    );
  }

  // Order Booking Request
  const parsedOrder = createCustomerOrderBookingSchema.safeParse(body);
  if (!parsedOrder.success) {
    return NextResponse.json(
      { error: parsedOrder.error.issues[0]?.message ?? "Invalid order booking." },
      { status: 400 }
    );
  }

  const od = parsedOrder.data;
  const { data: biz } = await admin
    .from("businesses")
    .select("id, name, is_active, business_categories(slug)")
    .eq("id", od.businessId)
    .maybeSingle();

  if (!biz || !biz.is_active) {
    return NextResponse.json({ error: "Business not found." }, { status: 404 });
  }

  const cat = Array.isArray(biz.business_categories)
    ? biz.business_categories[0]
    : biz.business_categories;

  // Link customer to shop in CRM if not linked yet
  const { data: existingLink } = await admin
    .from("customer_business_links")
    .select("id")
    .eq("business_id", biz.id)
    .eq("phone_e164", customerPhone)
    .maybeSingle();

  if (!existingLink) {
    await admin.from("customer_business_links").insert({
      business_id: biz.id,
      customer_user_id: ctx.userId,
      phone_e164: customerPhone,
      full_name: ctx.fullName,
      marketing_consent: false,
    });
  }

  const booking = await createCustomerOrderBooking({
    businessId: biz.id,
    businessName: biz.name,
    categorySlug: cat?.slug ?? null,
    customerUserId: ctx.userId,
    customerName: ctx.fullName,
    customerPhone,
    fulfillmentType: od.fulfillmentType,
    preferredAt: new Date(od.preferredAt).toISOString(),
    deliveryAddress: od.deliveryAddress?.trim() || null,
    notes: od.notes?.trim() || null,
    items: od.items,
  });

  return NextResponse.json({ orderBooking: booking }, { status: 201 });
}

export async function PATCH(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "customer")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = customerCancelBookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request." },
      { status: 400 }
    );
  }

  const { bookingType, bookingId } = parsed.data;
  const admin = createAdminClient();
  const phone = ctx.phoneE164 ?? null;

  if (bookingType === "service") {
    if (!phone) {
      return NextResponse.json({ error: "Phone number missing." }, { status: 400 });
    }
    const { data: appt } = await admin
      .from("appointments")
      .select("id, status")
      .eq("id", bookingId)
      .eq("customer_phone_e164", phone)
      .maybeSingle();

    if (!appt) {
      return NextResponse.json({ error: "Appointment not found." }, { status: 404 });
    }
    if (appt.status === "completed") {
      return NextResponse.json(
        { error: "Completed appointments cannot be cancelled." },
        { status: 400 }
      );
    }

    await admin
      .from("appointments")
      .update({ status: "cancelled" })
      .eq("id", appt.id);

    return NextResponse.json({ ok: true });
  }

  const res = await updateOrderBookingStatus({
    bookingId,
    customerUserId: ctx.userId,
    customerPhone: phone,
    status: "cancelled",
  });
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.statusCode });
  }
  return NextResponse.json({ ok: true, booking: res.booking });
}
