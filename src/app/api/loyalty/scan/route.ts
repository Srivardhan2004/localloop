import { NextResponse } from "next/server";
import { verifyLoyaltyQrInput } from "@/lib/loyalty/qr";
import {
  creditLoyaltyForCard,
  getLoyaltyActorContext,
} from "@/lib/loyalty/service";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { qrScanActionSchema } from "@/lib/validators/phase7";

const QR_VISIT_COOLDOWN_MS = 5 * 60 * 1000;

export async function POST(request: Request) {
  const access = await getLoyaltyActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canScanQr) {
    return NextResponse.json(
      { error: "You do not have QR scanning permission for this business." },
      { status: 403 }
    );
  }

  const rl = checkRateLimit(`qr:${access.actor.userId}`, 60, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `QR scan rate limit reached. Retry in ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = qrScanActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid QR scan request." },
      { status: 400 }
    );
  }

  const { qrInput, action, rewardId, notes } = parsed.data;
  const verified = verifyLoyaltyQrInput(qrInput, access.actor.businessId);
  if (!verified.ok) {
    return NextResponse.json({ error: verified.error }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: card } = await admin
    .from("loyalty_cards")
    .select(
      "id, business_id, customer_link_id, card_code, current_visits, lifetime_visits, points_balance, lifetime_points, last_credited_at, customer_business_links(full_name, phone_e164)"
    )
    .eq("business_id", access.actor.businessId)
    .eq("card_code", verified.cardCode)
    .maybeSingle();

  if (!card) {
    return NextResponse.json(
      { error: "Loyalty card not found for this business." },
      { status: 404 }
    );
  }

  if (action === "credit_visit") {
    if (card.last_credited_at) {
      const elapsed = Date.now() - Date.parse(card.last_credited_at);
      if (elapsed < QR_VISIT_COOLDOWN_MS) {
        return NextResponse.json(
          {
            error:
              "Duplicate visit blocked: this loyalty card was already credited within the last 5 minutes.",
          },
          { status: 429 }
        );
      }
    }

    const { data: program } = await admin
      .from("loyalty_programs")
      .select("min_spend_per_visit")
      .eq("business_id", access.actor.businessId)
      .maybeSingle();

    const creditRes = await creditLoyaltyForCard({
      businessId: access.actor.businessId,
      customerLinkId: card.customer_link_id,
      billAmount: Number(program?.min_spend_per_visit ?? 100),
      saleId: null,
      txType: "earn_qr_visit",
      actorUserId: access.actor.userId,
    });

    if (!creditRes.credited) {
      return NextResponse.json(
        { error: creditRes.reason ?? "Could not credit loyalty visit." },
        { status: 400 }
      );
    }
  }

  if (action === "redeem_reward") {
    if (!rewardId) {
      return NextResponse.json(
        { error: "Select a reward to redeem." },
        { status: 400 }
      );
    }

    const { data: reward } = await admin
      .from("rewards")
      .select("id, title, status, expires_at")
      .eq("id", rewardId)
      .eq("card_id", card.id)
      .eq("business_id", access.actor.businessId)
      .maybeSingle();

    if (!reward) {
      return NextResponse.json({ error: "Reward not found." }, { status: 404 });
    }
    if (reward.status !== "available") {
      return NextResponse.json(
        { error: `Reward is already ${reward.status}.` },
        { status: 400 }
      );
    }
    if (reward.expires_at && Date.parse(reward.expires_at) < Date.now()) {
      await admin
        .from("rewards")
        .update({ status: "expired" })
        .eq("id", reward.id);
      return NextResponse.json(
        { error: "This reward has expired." },
        { status: 400 }
      );
    }

    await admin
      .from("rewards")
      .update({
        status: "redeemed",
        redeemed_at: new Date().toISOString(),
        redeemed_by: access.actor.userId,
      })
      .eq("id", reward.id);

    await admin.from("loyalty_transactions").insert({
      business_id: access.actor.businessId,
      card_id: card.id,
      tx_type: "redeem_reward",
      visits_delta: 0,
      points_delta: 0,
      notes: notes || `Redeemed reward: ${reward.title}`,
      actor_user_id: access.actor.userId,
    });
  }

  // Reload refreshed card + available rewards + program
  const [{ data: updatedCard }, { data: rewards }, { data: program }] =
    await Promise.all([
      admin
        .from("loyalty_cards")
        .select(
          "id, card_code, current_visits, lifetime_visits, points_balance, lifetime_points, last_credited_at, customer_business_links(full_name, phone_e164)"
        )
        .eq("id", card.id)
        .single(),
      admin
        .from("rewards")
        .select("id, title, reward_type, reward_value, status, expires_at, created_at")
        .eq("card_id", card.id)
        .eq("status", "available")
        .order("created_at", { ascending: false }),
      admin
        .from("loyalty_programs")
        .select("name, program_type, visits_required, points_to_redeem, spend_milestone_amount, reward_title")
        .eq("business_id", access.actor.businessId)
        .maybeSingle(),
    ]);

  return NextResponse.json({
    ok: true,
    verifiedSignature: verified.verifiedSignature,
    card: updatedCard,
    rewards: rewards ?? [],
    program: program ?? null,
  });
}
