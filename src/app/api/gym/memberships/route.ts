import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCrmActorContext } from "@/lib/crm/access";
import {
  addDaysToIsoDate,
  classifyMembershipRenewal,
  computeGymAnalytics,
} from "@/lib/gym/metrics";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  createGymPlanSchema,
  enrollGymMemberSchema,
} from "@/lib/validators/phase11";

export async function GET() {
  const access = await getCrmActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const admin = createAdminClient();
  const [plansRes, membershipsRes, attendanceRes, staffRes] = await Promise.all([
    admin
      .from("gym_membership_plans")
      .select("*")
      .eq("business_id", access.actor.businessId)
      .order("duration_days", { ascending: true }),
    admin
      .from("gym_memberships")
      .select("*")
      .eq("business_id", access.actor.businessId)
      .order("end_date", { ascending: true })
      .limit(100),
    admin
      .from("attendance")
      .select("*")
      .eq("business_id", access.actor.businessId)
      .order("checkin_at", { ascending: false })
      .limit(60),
    admin
      .from("business_employees")
      .select("id, role_title, user_profiles!business_employees_user_id_fkey(full_name)")
      .eq("business_id", access.actor.businessId)
      .eq("status", "active"),
  ]);

  if (plansRes.error || membershipsRes.error) {
    return NextResponse.json(
      {
        error:
          "Phase 11 Gym tables are not ready yet. Run 0011_phase11_gym_medical.sql in Supabase SQL Editor.",
        migrationMissing: true,
      },
      { status: 503 }
    );
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const memberships = (membershipsRes.data ?? []).map((m) => {
    const { health, daysRemaining } = classifyMembershipRenewal(
      m.end_date,
      m.status,
      todayIso
    );
    return {
      ...m,
      amount_paid: Number(m.amount_paid) || 0,
      renewal_health: health,
      days_remaining: daysRemaining,
    };
  });

  const analytics = computeGymAnalytics({
    memberships,
    attendanceDates: (attendanceRes.data ?? []).map((a) => a.checkin_date),
    todayIso,
  });

  const trainers = (staffRes.data ?? []).map((s) => {
    const prof = Array.isArray(s.user_profiles)
      ? s.user_profiles[0]
      : s.user_profiles;
    return {
      id: s.id,
      full_name: prof?.full_name ?? "Trainer",
      role_title: s.role_title,
    };
  });

  return NextResponse.json({
    plans: plansRes.data ?? [],
    memberships,
    attendance: attendanceRes.data ?? [],
    trainers,
    analytics,
  });
}

export async function POST(request: Request) {
  const access = await getCrmActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const admin = createAdminClient();
  const mode = body.mode === "plan" ? "plan" : "enroll";

  if (mode === "plan") {
    if (!access.actor.isOwner) {
      return NextResponse.json(
        { error: "Only the business owner can create membership plans." },
        { status: 403 }
      );
    }

    const parsedPlan = createGymPlanSchema.safeParse(body);
    if (!parsedPlan.success) {
      return NextResponse.json(
        { error: parsedPlan.error.issues[0]?.message ?? "Invalid plan payload." },
        { status: 400 }
      );
    }

    const p = parsedPlan.data;
    const { data: plan, error: planErr } = await admin
      .from("gym_membership_plans")
      .insert({
        business_id: access.actor.businessId,
        name: p.name,
        duration_type: p.durationType,
        duration_days: p.durationDays,
        price: p.price,
        referral_bonus_days: p.referralBonusDays,
      })
      .select("*")
      .single();

    if (planErr || !plan) {
      return NextResponse.json(
        { error: planErr?.message ?? "Failed to create gym plan." },
        { status: 500 }
      );
    }
    return NextResponse.json({ plan }, { status: 201 });
  }

  if (!access.actor.isOwner && !access.actor.canRegisterCustomers && !access.actor.canBill) {
    return NextResponse.json(
      { error: "You do not have permission to enroll members." },
      { status: 403 }
    );
  }

  const parsedEnroll = enrollGymMemberSchema.safeParse(body);
  if (!parsedEnroll.success) {
    return NextResponse.json(
      {
        error:
          parsedEnroll.error.issues[0]?.message ?? "Invalid membership payload.",
      },
      { status: 400 }
    );
  }

  const d = parsedEnroll.data;
  const nowIso = new Date().toISOString();
  const todayIso = nowIso.slice(0, 10);
  const endDate = addDaysToIsoDate(todayIso, d.durationDays);

  // 1. Upsert CRM link
  let customerLinkId: string | null = null;
  const { data: existingLink } = await admin
    .from("customer_business_links")
    .select("id, total_visits, total_spent")
    .eq("business_id", access.actor.businessId)
    .eq("phone_e164", d.memberPhone)
    .maybeSingle();

  if (existingLink) {
    customerLinkId = existingLink.id;
    await admin
      .from("customer_business_links")
      .update({
        full_name: d.memberName,
        total_visits: (existingLink.total_visits ?? 0) + 1,
        total_spent:
          Math.round(
            ((Number(existingLink.total_spent) || 0) + d.amountPaid) * 100
          ) / 100,
        last_visit_at: nowIso,
      })
      .eq("id", existingLink.id);
  } else {
    const { data: createdLink } = await admin
      .from("customer_business_links")
      .insert({
        business_id: access.actor.businessId,
        phone_e164: d.memberPhone,
        full_name: d.memberName,
        total_visits: 1,
        total_spent: d.amountPaid,
        first_visit_at: nowIso,
        last_visit_at: nowIso,
      })
      .select("id")
      .single();
    customerLinkId = createdLink?.id ?? null;
  }

  // 2. Record unified sale + payment
  let saleId: string | null = null;
  if (d.amountPaid > 0) {
    const billNumber = `GYM-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomBytes(2)
      .toString("hex")
      .toUpperCase()}`;

    const { data: saleRow } = await admin
      .from("sales")
      .insert({
        business_id: access.actor.businessId,
        bill_number: billNumber,
        customer_link_id: customerLinkId,
        customer_name: d.memberName,
        customer_phone_e164: d.memberPhone,
        subtotal_amount: d.amountPaid,
        discount_amount: 0,
        tax_amount: 0,
        total_amount: d.amountPaid,
        cogs_amount: 0,
        payment_method: d.paymentMethod,
        payment_status: "paid",
        notes: `Gym Membership: ${d.planName}`,
        sold_by: access.actor.userId,
        sold_at: nowIso,
      })
      .select("id")
      .single();

    if (saleRow) {
      saleId = saleRow.id;
      await Promise.all([
        admin.from("sale_items").insert({
          sale_id: saleRow.id,
          business_id: access.actor.businessId,
          item_type: "service",
          item_name: `Gym Plan: ${d.planName}`,
          unit: "plan",
          quantity: 1,
          unit_price: d.amountPaid,
          unit_cost: 0,
          line_total: d.amountPaid,
        }),
        admin.from("payments").insert({
          sale_id: saleRow.id,
          business_id: access.actor.businessId,
          payment_method: d.paymentMethod,
          amount: d.amountPaid,
          paid_at: nowIso,
        }),
      ]);
    }
  }

  // 3. Insert membership
  const { data: membership, error: memErr } = await admin
    .from("gym_memberships")
    .insert({
      business_id: access.actor.businessId,
      customer_link_id: customerLinkId,
      plan_id: d.planId ?? null,
      member_name: d.memberName,
      member_phone_e164: d.memberPhone,
      plan_name: d.planName,
      duration_type: d.durationType,
      start_date: todayIso,
      end_date: endDate,
      amount_paid: d.amountPaid,
      payment_method: d.paymentMethod,
      trainer_employee_id: d.trainerEmployeeId ?? null,
      trainer_name: d.trainerName ?? null,
      referred_by_phone_e164: d.referredByPhone ?? null,
      sale_id: saleId,
      status: "active",
      notes: d.notes ?? null,
    })
    .select("*")
    .single();

  if (memErr || !membership) {
    return NextResponse.json(
      { error: memErr?.message ?? "Failed to enroll gym member." },
      { status: 500 }
    );
  }

  // 4. Referral bonus days for active referrer (if provided & different phone)
  let referralExtended = false;
  if (
    d.referredByPhone &&
    d.referredByPhone !== d.memberPhone &&
    d.referralBonusDays > 0
  ) {
    const { data: refMember } = await admin
      .from("gym_memberships")
      .select("id, end_date")
      .eq("business_id", access.actor.businessId)
      .eq("member_phone_e164", d.referredByPhone)
      .eq("status", "active")
      .order("end_date", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (refMember) {
      const nextEnd = addDaysToIsoDate(
        refMember.end_date,
        d.referralBonusDays
      );
      await admin
        .from("gym_memberships")
        .update({ end_date: nextEnd })
        .eq("id", refMember.id);
      referralExtended = true;
    }
  }

  return NextResponse.json(
    { membership, referralExtended },
    { status: 201 }
  );
}
