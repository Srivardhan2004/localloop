import { NextResponse } from "next/server";
import { normalizeIndianPhone } from "@/lib/auth/phone";
import { evaluateCouponDiscount } from "@/lib/loyalty/engine";
import { getSalesActorContext } from "@/lib/sales/access";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateCouponSchema } from "@/lib/validators/phase7";

export async function POST(request: Request) {
  const access = await getSalesActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canBill) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = validateCouponSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid coupon check." }, { status: 400 });
  }

  const code = parsed.data.code.toUpperCase();
  const admin = createAdminClient();

  const { data: coupon } = await admin
    .from("coupons")
    .select("*")
    .eq("business_id", access.actor.businessId)
    .eq("code", code)
    .maybeSingle();

  if (!coupon) {
    return NextResponse.json(
      { error: `Coupon "${code}" not found for this business.` },
      { status: 404 }
    );
  }

  let customerRedemptionCount = 0;
  const normalizedPhone = parsed.data.customerPhone
    ? normalizeIndianPhone(parsed.data.customerPhone)
    : null;

  if (normalizedPhone) {
    const { data: link } = await admin
      .from("customer_business_links")
      .select("id")
      .eq("business_id", access.actor.businessId)
      .eq("phone_e164", normalizedPhone)
      .maybeSingle();

    if (link) {
      const { count } = await admin
        .from("coupon_redemptions")
        .select("id", { count: "exact" })
        .eq("coupon_id", coupon.id)
        .eq("customer_link_id", link.id);
      customerRedemptionCount = count ?? 0;
    }
  }

  const evalRes = evaluateCouponDiscount({
    coupon: {
      code: coupon.code,
      discount_type: coupon.discount_type,
      discount_value: Number(coupon.discount_value),
      min_order_amount: Number(coupon.min_order_amount),
      max_discount_amount:
        coupon.max_discount_amount !== null
          ? Number(coupon.max_discount_amount)
          : null,
      max_redemptions: coupon.max_redemptions,
      per_customer_limit: Number(coupon.per_customer_limit),
      times_redeemed: Number(coupon.times_redeemed),
      valid_from: coupon.valid_from,
      valid_until: coupon.valid_until,
      is_active: coupon.is_active,
    },
    subtotal: parsed.data.subtotal,
    customerRedemptionCount,
  });

  if (!evalRes.ok) {
    return NextResponse.json({ error: evalRes.error }, { status: 400 });
  }

  return NextResponse.json({
    valid: true,
    code: coupon.code,
    title: coupon.title,
    discountAmount: evalRes.discountAmount,
  });
}
