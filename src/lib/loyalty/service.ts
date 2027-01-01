import crypto from "node:crypto";
import {
  getCurrentUserContext,
  preferEmployeePortalActor,
} from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { computeLoyaltyEarn, type LoyaltyProgramRule } from "@/lib/loyalty/engine";
import { createAdminClient } from "@/lib/supabase/admin";

export interface LoyaltyActorContext {
  userId: string;
  businessId: string;
  businessName: string;
  categorySlug: string | null;
  isOwner: boolean;
  canScanQr: boolean;
}

export async function getLoyaltyActorContext(): Promise<
  | { ok: true; actor: LoyaltyActorContext }
  | { ok: false; status: 401 | 403 | 404; error: string }
> {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const useEmployeeCtx = await preferEmployeePortalActor(ctx);

  if (!useEmployeeCtx && hasRequiredRole(ctx.roles, "business_owner")) {
    const biz = ctx.ownedBusinesses[0];
    if (!biz) {
      return { ok: false, status: 404, error: "Business not found." };
    }
    return {
      ok: true,
      actor: {
        userId: ctx.userId,
        businessId: biz.id,
        businessName: biz.name,
        categorySlug: biz.category_slug,
        isOwner: true,
        canScanQr: true,
      },
    };
  }

  if (hasRequiredRole(ctx.roles, "business_employee")) {
    const emp = ctx.employeeAssignments.find((a) => a.status === "active");
    if (!emp) {
      return {
        ok: false,
        status: 403,
        error: "No active business staff assignment found.",
      };
    }

    return {
      ok: true,
      actor: {
        userId: ctx.userId,
        businessId: emp.business_id,
        businessName: emp.business_name,
        categorySlug: emp.category_slug,
        isOwner: false,
        canScanQr: Boolean(emp.permissions?.can_scan_qr),
      },
    };
  }

  return { ok: false, status: 403, error: "Forbidden" };
}

export async function ensureLoyaltyCardForLink(input: {
  businessId: string;
  customerLinkId: string;
  programId?: string | null;
}) {
  const admin = createAdminClient();

  const { data: existing } = await admin
    .from("loyalty_cards")
    .select(
      "id, card_code, current_visits, lifetime_visits, points_balance, lifetime_points, last_credited_at"
    )
    .eq("business_id", input.businessId)
    .eq("customer_link_id", input.customerLinkId)
    .maybeSingle();

  if (existing) return existing;

  const cardCode = `LC-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const { data: created, error } = await admin
    .from("loyalty_cards")
    .insert({
      business_id: input.businessId,
      customer_link_id: input.customerLinkId,
      program_id: input.programId ?? null,
      card_code: cardCode,
    })
    .select(
      "id, card_code, current_visits, lifetime_visits, points_balance, lifetime_points, last_credited_at"
    )
    .single();

  if (error || !created) return null;
  return created;
}

export async function creditLoyaltyForCard(input: {
  businessId: string;
  customerLinkId: string;
  billAmount: number;
  saleId: string | null;
  txType: "earn_sale" | "earn_qr_visit";
  actorUserId: string;
}) {
  const admin = createAdminClient();

  const { data: program } = await admin
    .from("loyalty_programs")
    .select("*")
    .eq("business_id", input.businessId)
    .maybeSingle();

  if (!program || !program.is_active) {
    return { credited: false, reason: "No active loyalty program." };
  }

  const card = await ensureLoyaltyCardForLink({
    businessId: input.businessId,
    customerLinkId: input.customerLinkId,
    programId: program.id,
  });

  if (!card) {
    return { credited: false, reason: "Could not initialize loyalty card." };
  }

  const rule: LoyaltyProgramRule = {
    program_type: program.program_type,
    visits_required: Number(program.visits_required),
    points_per_100: Number(program.points_per_100),
    points_to_redeem: Number(program.points_to_redeem),
    spend_milestone_amount: Number(program.spend_milestone_amount),
    min_spend_per_visit: Number(program.min_spend_per_visit),
    reward_type: program.reward_type,
    reward_title: program.reward_title,
    reward_value: Number(program.reward_value),
    reward_expiry_days: program.reward_expiry_days,
    is_active: program.is_active,
  };

  const outcome = computeLoyaltyEarn({
    program: rule,
    currentVisits: Number(card.current_visits) || 0,
    pointsBalance: Number(card.points_balance) || 0,
    billAmount: input.billAmount,
  });

  if (!outcome.qualified) {
    return { credited: false, reason: outcome.reason ?? "Did not qualify." };
  }

  const { error: txErr } = await admin.from("loyalty_transactions").insert({
    business_id: input.businessId,
    card_id: card.id,
    sale_id: input.saleId,
    tx_type: input.txType,
    visits_delta: outcome.visitsDelta,
    points_delta: outcome.pointsDelta,
    notes:
      input.txType === "earn_sale"
        ? `Credited from bill ₹${input.billAmount}`
        : "Credited via QR scan",
    actor_user_id: input.actorUserId,
  });

  if (txErr) {
    return { credited: false, reason: "Already credited for this transaction." };
  }

  await admin
    .from("loyalty_cards")
    .update({
      program_id: program.id,
      current_visits: outcome.nextCurrentVisits,
      lifetime_visits: (Number(card.lifetime_visits) || 0) + outcome.visitsDelta,
      points_balance: outcome.nextPointsBalance,
      lifetime_points: (Number(card.lifetime_points) || 0) + outcome.pointsDelta,
      last_credited_at: new Date().toISOString(),
    })
    .eq("id", card.id);

  if (outcome.rewardsUnlocked > 0) {
    const expiresAt = rule.reward_expiry_days
      ? new Date(
          Date.now() + rule.reward_expiry_days * 24 * 60 * 60 * 1000
        ).toISOString()
      : null;

    const rewardRows = Array.from({ length: outcome.rewardsUnlocked }).map(
      () => ({
        business_id: input.businessId,
        card_id: card.id,
        customer_link_id: input.customerLinkId,
        title: rule.reward_title,
        reward_type: rule.reward_type,
        reward_value: rule.reward_value,
        status: "available",
        expires_at: expiresAt,
      })
    );

    await admin.from("rewards").insert(rewardRows);
    await admin.from("loyalty_transactions").insert({
      business_id: input.businessId,
      card_id: card.id,
      sale_id: input.saleId,
      tx_type: "unlock_reward",
      visits_delta: 0,
      points_delta: 0,
      notes: `Unlocked ${outcome.rewardsUnlocked}x ${rule.reward_title}`,
      actor_user_id: input.actorUserId,
    });
  }

  return {
    credited: true,
    cardCode: card.card_code,
    rewardsUnlocked: outcome.rewardsUnlocked,
  };
}
