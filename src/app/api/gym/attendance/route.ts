import { NextResponse } from "next/server";
import { getCrmActorContext } from "@/lib/crm/access";
import { classifyMembershipRenewal } from "@/lib/gym/metrics";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkInGymMemberSchema } from "@/lib/validators/phase11";

export async function POST(request: Request) {
  const access = await getCrmActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = checkInGymMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid check-in payload." },
      { status: 400 }
    );
  }

  const { membershipId, notes } = parsed.data;
  const admin = createAdminClient();

  const { data: membership } = await admin
    .from("gym_memberships")
    .select("id, member_name, member_phone_e164, end_date, status")
    .eq("id", membershipId)
    .eq("business_id", access.actor.businessId)
    .maybeSingle();

  if (!membership) {
    return NextResponse.json(
      { error: "Membership not found." },
      { status: 404 }
    );
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const { health } = classifyMembershipRenewal(
    membership.end_date,
    membership.status,
    todayIso
  );

  if (health === "expired" || health === "cancelled") {
    return NextResponse.json(
      {
        error: `Cannot check in ${membership.member_name}: membership is ${health}. Please renew first.`,
      },
      { status: 400 }
    );
  }

  const { data: row, error } = await admin
    .from("attendance")
    .insert({
      business_id: access.actor.businessId,
      membership_id: membership.id,
      member_name: membership.member_name,
      member_phone_e164: membership.member_phone_e164,
      checkin_date: todayIso,
      recorded_by: access.actor.userId,
      notes: notes ?? null,
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: `${membership.member_name} has already checked in today.` },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: error.message || "Failed to record check-in." },
      { status: 500 }
    );
  }

  return NextResponse.json({ attendance: row }, { status: 201 });
}
