import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { adminCustomerActionSchema } from "@/lib/validators/phase10";

export async function GET() {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "super_admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const admin = createAdminClient();
  const [customersRes, linksRes, cardsRes] = await Promise.all([
    admin
      .from("customers")
      .select(
        "id, normalized_phone, marketing_opt_in, referral_code, created_at, user_profiles!customers_id_fkey(full_name, email, is_active)"
      )
      .order("created_at", { ascending: false })
      .limit(150),
    admin
      .from("customer_business_links")
      .select("customer_user_id, total_visits, total_spent, last_visit_at"),
    admin
      .from("loyalty_cards")
      .select("customer_link_id, customer_business_links(customer_user_id)"),
  ]);

  if (customersRes.error) {
    return NextResponse.json(
      { error: customersRes.error.message || "Failed to load customers." },
      { status: 500 }
    );
  }

  const linkStats = new Map<
    string,
    { shopsCount: number; visits: number; spent: number; lastVisit: string | null }
  >();
  for (const l of linksRes.data ?? []) {
    if (!l.customer_user_id) continue;
    const prev = linkStats.get(l.customer_user_id) ?? {
      shopsCount: 0,
      visits: 0,
      spent: 0,
      lastVisit: null,
    };
    prev.shopsCount += 1;
    prev.visits += Number(l.total_visits) || 0;
    prev.spent += Number(l.total_spent) || 0;
    if (
      l.last_visit_at &&
      (!prev.lastVisit || l.last_visit_at > prev.lastVisit)
    ) {
      prev.lastVisit = l.last_visit_at;
    }
    linkStats.set(l.customer_user_id, prev);
  }

  const cardCounts = new Map<string, number>();
  for (const c of cardsRes.data ?? []) {
    const link = Array.isArray(c.customer_business_links)
      ? c.customer_business_links[0]
      : c.customer_business_links;
    const uid = link?.customer_user_id;
    if (!uid) continue;
    cardCounts.set(uid, (cardCounts.get(uid) ?? 0) + 1);
  }

  const customers = (customersRes.data ?? []).map((c) => {
    const profile = Array.isArray(c.user_profiles)
      ? c.user_profiles[0]
      : c.user_profiles;
    const stats = linkStats.get(c.id) ?? {
      shopsCount: 0,
      visits: 0,
      spent: 0,
      lastVisit: null,
    };

    return {
      id: c.id,
      full_name: profile?.full_name ?? "Customer",
      email: profile?.email ?? null,
      phone_e164: c.normalized_phone ?? "N/A",
      is_active: profile?.is_active ?? true,
      marketing_opt_in: c.marketing_opt_in,
      referral_code: c.referral_code,
      shops_connected: stats.shopsCount,
      total_visits: stats.visits,
      total_spent: Math.round(stats.spent * 100) / 100,
      loyalty_cards: cardCounts.get(c.id) ?? 0,
      last_visit_at: stats.lastVisit,
      created_at: c.created_at,
    };
  });

  return NextResponse.json({ customers });
}

export async function PATCH(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "super_admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = adminCustomerActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid customer action." },
      { status: 400 }
    );
  }

  const { customerId, action, reason } = parsed.data;
  if (action === "suspend" && !reason.trim()) {
    return NextResponse.json(
      { error: "Please provide a reason before suspending a customer account." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const nextActive = action === "reactivate";

  const { data: updated, error: updErr } = await admin
    .from("user_profiles")
    .update({ is_active: nextActive })
    .eq("id", customerId)
    .select("id, is_active")
    .maybeSingle();

  if (updErr || !updated) {
    return NextResponse.json(
      { error: updErr?.message ?? "Customer account not found." },
      { status: updErr ? 500 : 404 }
    );
  }

  await admin.from("audit_logs").insert({
    actor_user_id: ctx.userId,
    action: `customer.${action}`,
    entity_type: "customer",
    entity_id: customerId,
    metadata: {
      is_active: nextActive,
      reason: reason || null,
    },
  });

  return NextResponse.json({ ok: true, customer: updated });
}
