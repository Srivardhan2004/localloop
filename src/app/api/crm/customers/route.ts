import { NextResponse } from "next/server";
import { getCrmActorContext } from "@/lib/crm/access";
import {
  classifyCustomerSegments,
  computeCrmSummary,
} from "@/lib/crm/segmentation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { upsertCrmCustomerSchema } from "@/lib/validators/phase6";

export async function GET() {
  const access = await getCrmActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canRegisterCustomers && !access.actor.canBill) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customer_business_links")
    .select(
      "id, customer_user_id, phone_e164, full_name, email, birthday, total_visits, total_spent, first_visit_at, last_visit_at, preferences, marketing_consent, whatsapp_consent, sms_consent, email_consent, created_at"
    )
    .eq("business_id", access.actor.businessId)
    .order("last_visit_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: "Phase 6 CRM tables are not installed yet.", migrationMissing: true },
      { status: 503 }
    );
  }

  const now = new Date();
  const customers = (data ?? []).map((row) => {
    const classification = classifyCustomerSegments(
      {
        total_visits: row.total_visits,
        total_spent: Number(row.total_spent) || 0,
        last_visit_at: row.last_visit_at,
        first_visit_at: row.first_visit_at,
        marketing_consent: row.marketing_consent,
      },
      now
    );

    return {
      ...row,
      total_spent: Number(row.total_spent) || 0,
      ...classification,
    };
  });

  const summary = computeCrmSummary(
    customers.map((c) => ({
      total_visits: c.total_visits,
      total_spent: c.total_spent,
      last_visit_at: c.last_visit_at,
      first_visit_at: c.first_visit_at,
      marketing_consent: c.marketing_consent,
    })),
    now
  );

  return NextResponse.json({ customers, summary });
}

export async function POST(request: Request) {
  const access = await getCrmActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canRegisterCustomers && !access.actor.canBill) {
    return NextResponse.json(
      { error: "You do not have permission to register customers." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = upsertCrmCustomerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid customer payload." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const supabase = await createClient();
  const admin = createAdminClient();

  // Check if customer already exists in this business by normalized phone
  const { data: existingLink } = await supabase
    .from("customer_business_links")
    .select("id")
    .eq("business_id", access.actor.businessId)
    .eq("phone_e164", d.phone)
    .maybeSingle();

  if (existingLink) {
    return NextResponse.json(
      {
        error:
          "A customer with this mobile number is already registered in your business.",
        existingLinkId: existingLink.id,
      },
      { status: 409 }
    );
  }

  // Link to global LocalLoop customer account if one already exists
  const { data: globalCustomer } = await admin
    .from("customers")
    .select("id")
    .eq("normalized_phone", d.phone)
    .maybeSingle();

  const { data: created, error: insErr } = await supabase
    .from("customer_business_links")
    .insert({
      business_id: access.actor.businessId,
      customer_user_id: globalCustomer?.id ?? null,
      phone_e164: d.phone,
      full_name: d.fullName,
      email: d.email || null,
      birthday: d.birthday,
      preferences: d.notes ? { notes: d.notes } : {},
      marketing_consent: d.marketingConsent,
      whatsapp_consent: d.whatsappConsent,
      sms_consent: d.smsConsent,
      email_consent: d.emailConsent,
      consent_updated_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (insErr || !created) {
    return NextResponse.json(
      { error: insErr?.message ?? "Failed to register customer." },
      { status: 500 }
    );
  }

  // Record explicit initial consent choices
  const consentRows = [
    { channel: "marketing", consented: d.marketingConsent },
    { channel: "whatsapp", consented: d.whatsappConsent },
    { channel: "sms", consented: d.smsConsent },
    { channel: "email", consented: d.emailConsent },
  ].map((c) => ({
    business_id: access.actor.businessId,
    customer_link_id: created.id,
    channel: c.channel,
    consented: c.consented,
    source: "in_store",
    actor_user_id: access.actor.userId,
  }));

  await supabase.from("customer_consents").insert(consentRows);

  return NextResponse.json({ ok: true, linkId: created.id }, { status: 201 });
}
