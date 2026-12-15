import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const deleteAccountSchema = z.object({
  confirmationText: z
    .string()
    .trim()
    .refine((v) => v === "DELETE", {
      message: 'Please type "DELETE" to confirm account deactivation.',
    }),
  reason: z.string().trim().max(300).optional().default(""),
});

export async function POST(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (hasRequiredRole(ctx.roles, "super_admin")) {
    return NextResponse.json(
      { error: "Super Admin accounts cannot be self-deactivated." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = deleteAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid confirmation." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  await admin
    .from("user_profiles")
    .update({ is_active: false })
    .eq("id", ctx.userId);

  if (hasRequiredRole(ctx.roles, "customer")) {
    await admin
      .from("customer_business_links")
      .update({
        marketing_consent: false,
        whatsapp_consent: false,
        sms_consent: false,
        email_consent: false,
        consent_updated_at: nowIso,
      })
      .eq("customer_user_id", ctx.userId);
  }

  if (hasRequiredRole(ctx.roles, "business_owner")) {
    for (const biz of ctx.ownedBusinesses) {
      await admin
        .from("businesses")
        .update({ is_active: false })
        .eq("id", biz.id)
        .eq("owner_id", ctx.userId);
    }
  }

  await admin.from("audit_logs").insert({
    actor_user_id: ctx.userId,
    business_id: ctx.ownedBusinesses[0]?.id ?? null,
    action: "account.deactivated_by_user",
    entity_type: "user_profile",
    entity_id: ctx.userId,
    metadata: { reason: parsed.data.reason || null },
  });

  const supabase = await createClient();
  await supabase.auth.signOut();

  return NextResponse.json({
    ok: true,
    message: "Your account has been deactivated and signed out.",
  });
}
