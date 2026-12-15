import { NextResponse } from "next/server";
import { getLoyaltyActorContext } from "@/lib/loyalty/service";
import { createClient } from "@/lib/supabase/server";
import { upsertLoyaltyProgramSchema } from "@/lib/validators/phase7";

export async function GET() {
  const access = await getLoyaltyActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const supabase = await createClient();
  const [progRes, cardsRes, couponsRes] = await Promise.all([
    supabase
      .from("loyalty_programs")
      .select("*")
      .eq("business_id", access.actor.businessId)
      .maybeSingle(),
    supabase
      .from("loyalty_cards")
      .select(
        "id, card_code, current_visits, lifetime_visits, points_balance, lifetime_points, last_credited_at, customer_business_links(full_name, phone_e164)"
      )
      .eq("business_id", access.actor.businessId)
      .order("updated_at", { ascending: false })
      .limit(50),
    supabase
      .from("coupons")
      .select("*")
      .eq("business_id", access.actor.businessId)
      .order("created_at", { ascending: false }),
  ]);

  if (progRes.error) {
    return NextResponse.json(
      { error: "Phase 7 loyalty tables are not installed yet.", migrationMissing: true },
      { status: 503 }
    );
  }

  return NextResponse.json({
    program: progRes.data ?? null,
    cards: cardsRes.data ?? [],
    coupons: couponsRes.data ?? [],
  });
}

export async function PUT(request: Request) {
  const access = await getLoyaltyActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.isOwner) {
    return NextResponse.json(
      { error: "Only the business owner can configure loyalty rules." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = upsertLoyaltyProgramSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid loyalty config." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const supabase = await createClient();

  const { data: program, error } = await supabase
    .from("loyalty_programs")
    .upsert(
      {
        business_id: access.actor.businessId,
        name: d.name,
        program_type: d.programType,
        visits_required: d.visitsRequired,
        points_per_100: d.pointsPer100,
        points_to_redeem: d.pointsToRedeem,
        spend_milestone_amount: d.spendMilestoneAmount,
        min_spend_per_visit: d.minSpendPerVisit,
        reward_type: d.rewardType,
        reward_title: d.rewardTitle,
        reward_value: d.rewardValue,
        reward_expiry_days: d.rewardExpiryDays ?? null,
        is_active: d.isActive,
      },
      { onConflict: "business_id" }
    )
    .select("*")
    .single();

  if (error || !program) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to save loyalty program." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, program });
}
