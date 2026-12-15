import { NextResponse } from "next/server";
import { getLoyaltyActorContext } from "@/lib/loyalty/service";
import { createClient } from "@/lib/supabase/server";
import { createCouponSchema } from "@/lib/validators/phase7";

export async function POST(request: Request) {
  const access = await getLoyaltyActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.isOwner) {
    return NextResponse.json(
      { error: "Only the business owner can create coupons." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createCouponSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid coupon data." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  if (d.discountType === "percentage" && d.discountValue > 100) {
    return NextResponse.json(
      { error: "Percentage discount cannot exceed 100%." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data: coupon, error } = await supabase
    .from("coupons")
    .insert({
      business_id: access.actor.businessId,
      code: d.code,
      title: d.title,
      description: d.description || null,
      discount_type: d.discountType,
      discount_value: d.discountValue,
      min_order_amount: d.minOrderAmount,
      max_discount_amount: d.maxDiscountAmount ?? null,
      max_redemptions: d.maxRedemptions ?? null,
      per_customer_limit: d.perCustomerLimit,
      valid_from: d.validFrom,
      valid_until: d.validUntil,
    })
    .select("*")
    .single();

  if (error || !coupon) {
    const status = error?.message?.includes("duplicate") ? 409 : 500;
    return NextResponse.json(
      { error: error?.message ?? "Failed to create coupon." },
      { status }
    );
  }

  return NextResponse.json({ coupon }, { status: 201 });
}

export async function PATCH(request: Request) {
  const access = await getLoyaltyActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.isOwner) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as {
    couponId?: string;
    isActive?: boolean;
  } | null;

  if (!body?.couponId || typeof body.isActive !== "boolean") {
    return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("coupons")
    .update({ is_active: body.isActive })
    .eq("id", body.couponId)
    .eq("business_id", access.actor.businessId);

  if (error) {
    return NextResponse.json(
      { error: error.message || "Failed to update coupon." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
