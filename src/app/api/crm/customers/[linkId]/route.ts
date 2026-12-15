import { NextResponse } from "next/server";
import { getCrmActorContext } from "@/lib/crm/access";
import { createClient } from "@/lib/supabase/server";
import { updateCrmCustomerSchema } from "@/lib/validators/phase6";

export async function GET(
  _request: Request,
  context: { params: Promise<{ linkId: string }> }
) {
  const access = await getCrmActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canRegisterCustomers && !access.actor.canBill) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { linkId } = await context.params;
  const supabase = await createClient();

  const { data: customer } = await supabase
    .from("customer_business_links")
    .select(
      "id, phone_e164, full_name, email, birthday, total_visits, total_spent, first_visit_at, last_visit_at, preferences, marketing_consent, whatsapp_consent, sms_consent, email_consent"
    )
    .eq("id", linkId)
    .eq("business_id", access.actor.businessId)
    .maybeSingle();

  if (!customer) {
    return NextResponse.json({ error: "Customer not found." }, { status: 404 });
  }

  const { data: purchases } = await supabase
    .from("sales")
    .select("id, bill_number, total_amount, discount_amount, payment_method, payment_status, sold_at")
    .eq("business_id", access.actor.businessId)
    .or(`customer_link_id.eq.${customer.id},customer_phone_e164.eq.${customer.phone_e164}`)
    .order("sold_at", { ascending: false })
    .limit(25);

  return NextResponse.json({
    customer: {
      ...customer,
      total_spent: Number(customer.total_spent) || 0,
    },
    purchases: purchases ?? [],
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ linkId: string }> }
) {
  const access = await getCrmActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canRegisterCustomers && !access.actor.isOwner) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { linkId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = updateCrmCustomerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid customer update." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const supabase = await createClient();

  const { data: current } = await supabase
    .from("customer_business_links")
    .select(
      "id, preferences, marketing_consent, whatsapp_consent, sms_consent, email_consent"
    )
    .eq("id", linkId)
    .eq("business_id", access.actor.businessId)
    .maybeSingle();

  if (!current) {
    return NextResponse.json({ error: "Customer not found." }, { status: 404 });
  }

  const patch: Record<string, unknown> = {};
  if (d.fullName !== undefined) patch.full_name = d.fullName;
  if (d.email !== undefined) patch.email = d.email || null;
  if (d.birthday !== undefined) patch.birthday = d.birthday;
  if (d.notes !== undefined) {
    patch.preferences = {
      ...((current.preferences as Record<string, unknown>) ?? {}),
      notes: d.notes,
    };
  }

  const consentLogs: Array<{
    business_id: string;
    customer_link_id: string;
    channel: string;
    consented: boolean;
    source: string;
    actor_user_id: string;
  }> = [];

  const consentPairs: Array<
    [
      keyof typeof d,
      "marketing_consent" | "whatsapp_consent" | "sms_consent" | "email_consent",
      "marketing" | "whatsapp" | "sms" | "email"
    ]
  > = [
    ["marketingConsent", "marketing_consent", "marketing"],
    ["whatsappConsent", "whatsapp_consent", "whatsapp"],
    ["smsConsent", "sms_consent", "sms"],
    ["emailConsent", "email_consent", "email"],
  ];

  for (const [inputKey, dbCol, channel] of consentPairs) {
    const nextVal = d[inputKey];
    if (typeof nextVal === "boolean" && nextVal !== current[dbCol]) {
      patch[dbCol] = nextVal;
      patch.consent_updated_at = new Date().toISOString();
      consentLogs.push({
        business_id: access.actor.businessId,
        customer_link_id: current.id,
        channel,
        consented: nextVal,
        source: "in_store",
        actor_user_id: access.actor.userId,
      });
    }
  }

  const { error: updErr } = await supabase
    .from("customer_business_links")
    .update(patch)
    .eq("id", current.id)
    .eq("business_id", access.actor.businessId);

  if (updErr) {
    return NextResponse.json(
      { error: updErr.message || "Failed to update customer." },
      { status: 500 }
    );
  }

  if (consentLogs.length > 0) {
    await supabase.from("customer_consents").insert(consentLogs);
  }

  return NextResponse.json({ ok: true });
}
