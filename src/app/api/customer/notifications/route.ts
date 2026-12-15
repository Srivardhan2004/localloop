import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { customerNotificationActionSchema } from "@/lib/validators/phase9";

export async function GET() {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "customer")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .select(
      "id, business_id, customer_link_id, notification_type, title, body, coupon_code, is_read, read_at, created_at, businesses(name)"
    )
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json(
      { error: error.message || "Failed to load notifications." },
      { status: 500 }
    );
  }

  return NextResponse.json({ notifications: data ?? [] });
}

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

  const parsed = customerNotificationActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid action." },
      { status: 400 }
    );
  }

  const { notificationId, action } = parsed.data;
  const supabase = await createClient();
  const admin = createAdminClient();

  const { data: notif } = await supabase
    .from("notifications")
    .select("id, business_id, customer_link_id, customer_user_id")
    .eq("id", notificationId)
    .maybeSingle();

  if (!notif) {
    return NextResponse.json(
      { error: "Notification not found." },
      { status: 404 }
    );
  }

  const nowIso = new Date().toISOString();
  const { error: readErr } = await supabase
    .from("notifications")
    .update({ is_read: true, read_at: nowIso })
    .eq("id", notif.id);

  if (readErr) {
    return NextResponse.json(
      { error: readErr.message || "Failed to update notification." },
      { status: 500 }
    );
  }

  if (action === "unsubscribe_business" && notif.customer_link_id) {
    const { error: optErr } = await supabase
      .from("customer_business_links")
      .update({
        marketing_consent: false,
        whatsapp_consent: false,
        sms_consent: false,
        email_consent: false,
        consent_updated_at: nowIso,
      })
      .eq("id", notif.customer_link_id)
      .eq("customer_user_id", ctx.userId);

    if (optErr) {
      return NextResponse.json(
        { error: optErr.message || "Failed to unsubscribe from offers." },
        { status: 500 }
      );
    }

    await admin.from("customer_consents").insert(
      (["marketing", "whatsapp", "sms", "email"] as const).map((channel) => ({
        business_id: notif.business_id,
        customer_link_id: notif.customer_link_id!,
        channel,
        consented: false,
        source: "customer_portal",
        actor_user_id: ctx.userId,
      }))
    );
  }

  return NextResponse.json({ ok: true });
}
