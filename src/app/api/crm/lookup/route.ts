import { NextResponse } from "next/server";
import { normalizeIndianPhone } from "@/lib/auth/phone";
import { getCrmActorContext } from "@/lib/crm/access";
import { classifyCustomerSegments } from "@/lib/crm/segmentation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const access = await getCrmActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canRegisterCustomers && !access.actor.canBill) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const rawPhone = searchParams.get("phone") ?? "";
  const normalized = normalizeIndianPhone(rawPhone);

  if (!normalized) {
    return NextResponse.json(
      { error: "Enter a valid 10-digit Indian mobile number." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const admin = createAdminClient();

  const [{ data: link, error }, { data: couponRows }] = await Promise.all([
    supabase
      .from("customer_business_links")
      .select(
        "id, full_name, phone_e164, total_visits, total_spent, last_visit_at, first_visit_at, marketing_consent"
      )
      .eq("business_id", access.actor.businessId)
      .eq("phone_e164", normalized)
      .maybeSingle(),
    admin
      .from("coupons")
      .select(
        "id, code, title, discount_type, discount_value, min_order_amount"
      )
      .eq("business_id", access.actor.businessId)
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  if (error) {
    return NextResponse.json(
      { error: "Customer lookup unavailable until Phase 6 SQL is run." },
      { status: 503 }
    );
  }

  const activeCoupons = (couponRows ?? []).map((c) => ({
    id: c.id,
    code: c.code,
    title: c.title,
    discount_type: c.discount_type,
    discount_value: Number(c.discount_value) || 0,
    min_order_amount: Number(c.min_order_amount) || 0,
  }));

  if (!link) {
    return NextResponse.json({
      found: false,
      isReturning: false,
      phoneE164: normalized,
      customer: null,
      loyaltyCard: null,
      availableRewards: [],
      activeCoupons,
    });
  }

  const classification = classifyCustomerSegments({
    total_visits: link.total_visits,
    total_spent: Number(link.total_spent) || 0,
    last_visit_at: link.last_visit_at,
    first_visit_at: link.first_visit_at,
    marketing_consent: link.marketing_consent,
  });

  let loyaltyCard: {
    card_code: string;
    current_visits: number;
    points_balance: number;
    program_name: string | null;
  } | null = null;
  let availableRewards: Array<{
    id: string;
    title: string;
    reward_type: string;
    reward_value: number;
  }> = [];

  try {
    const [{ data: cardRow }, { data: rewardRows }] = await Promise.all([
      admin
        .from("loyalty_cards")
        .select(
          "card_code, current_visits, points_balance, loyalty_programs(name)"
        )
        .eq("business_id", access.actor.businessId)
        .eq("customer_link_id", link.id)
        .maybeSingle(),
      admin
        .from("rewards")
        .select("id, title, reward_type, reward_value")
        .eq("business_id", access.actor.businessId)
        .eq("customer_link_id", link.id)
        .eq("status", "available"),
    ]);

    if (cardRow) {
      const prog = Array.isArray(cardRow.loyalty_programs)
        ? cardRow.loyalty_programs[0]
        : cardRow.loyalty_programs;
      loyaltyCard = {
        card_code: cardRow.card_code,
        current_visits: Number(cardRow.current_visits) || 0,
        points_balance: Number(cardRow.points_balance) || 0,
        program_name: prog?.name ?? null,
      };
    }

    availableRewards = (rewardRows ?? []).map((r) => ({
      id: r.id,
      title: r.title,
      reward_type: r.reward_type,
      reward_value: Number(r.reward_value) || 0,
    }));
  } catch {
    // Non-blocking if Phase 7 tables not present
  }

  return NextResponse.json({
    found: true,
    isReturning: (Number(link.total_visits) || 0) > 0,
    phoneE164: normalized,
    customer: {
      ...link,
      total_spent: Number(link.total_spent) || 0,
      ...classification,
    },
    loyaltyCard,
    availableRewards,
    activeCoupons,
  });
}
