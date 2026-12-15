import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { customerPortalLinkUpdateSchema } from "@/lib/validators/phase6";

export async function PATCH(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "customer")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = customerPortalLinkUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid preference update." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const supabase = await createClient();

  const { data: link } = await supabase
    .from("customer_business_links")
    .select(
      "id, business_id, customer_user_id, marketing_consent, whatsapp_consent, sms_consent, email_consent, is_favourite"
    )
    .eq("id", d.linkId)
    .eq("customer_user_id", ctx.userId)
    .maybeSingle();

  if (!link) {
    return NextResponse.json({ error: "Business link not found." }, { status: 404 });
  }

  const patch: Record<string, unknown> = {};
  if (typeof d.isFavourite === "boolean") {
    patch.is_favourite = d.isFavourite;
  }

  const consentLogs: Array<{
    business_id: string;
    customer_link_id: string;
    channel: string;
    consented: boolean;
    source: string;
    actor_user_id: string;
  }> = [];

  const channels: Array<
    [
      "marketingConsent" | "whatsappConsent" | "smsConsent" | "emailConsent",
      "marketing_consent" | "whatsapp_consent" | "sms_consent" | "email_consent",
      "marketing" | "whatsapp" | "sms" | "email"
    ]
  > = [
    ["marketingConsent", "marketing_consent", "marketing"],
    ["whatsappConsent", "whatsapp_consent", "whatsapp"],
    ["smsConsent", "sms_consent", "sms"],
    ["emailConsent", "email_consent", "email"],
  ];

  for (const [key, dbCol, channel] of channels) {
    const val = d[key];
    if (typeof val === "boolean" && val !== link[dbCol]) {
      patch[dbCol] = val;
      patch.consent_updated_at = new Date().toISOString();
      consentLogs.push({
        business_id: link.business_id,
        customer_link_id: link.id,
        channel,
        consented: val,
        source: "customer_portal",
        actor_user_id: ctx.userId,
      });
    }
  }

  const { error: updErr } = await supabase
    .from("customer_business_links")
    .update(patch)
    .eq("id", link.id)
    .eq("customer_user_id", ctx.userId);

  if (updErr) {
    return NextResponse.json(
      { error: updErr.message || "Failed to update preferences." },
      { status: 500 }
    );
  }

  if (consentLogs.length > 0) {
    const admin = createAdminClient();
    await admin.from("customer_consents").insert(consentLogs);
  }

  return NextResponse.json({ ok: true });
}
