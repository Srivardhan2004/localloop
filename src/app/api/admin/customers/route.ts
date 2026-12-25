import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { adminCustomerActionSchema } from "@/lib/validators/phase10";

export async function GET(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "super_admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const customerId = searchParams.get("customerId")?.trim();
  const admin = createAdminClient();

  if (customerId) {
    if (customerId.startsWith("crm:")) {
      const phone = customerId.slice(4).trim();
      const [linksRes, salesByPhone] = await Promise.all([
        admin
          .from("customer_business_links")
          .select(
            "id, business_id, phone_e164, full_name, total_visits, total_spent, last_visit_at, marketing_consent, businesses(name, city)"
          )
          .eq("phone_e164", phone),
        admin
          .from("sales")
          .select(
            "id, bill_number, business_id, total_amount, payment_method, payment_status, sold_at, businesses(name), payments(id, amount, payment_method, reference_no, paid_at)"
          )
          .eq("customer_phone_e164", phone)
          .order("sold_at", { ascending: false })
          .limit(40),
      ]);

      const linkIds = (linksRes.data ?? []).map((l) => l.id);
      const { data: cardsData } =
        linkIds.length > 0
          ? await admin
              .from("loyalty_cards")
              .select(
                "id, card_code, current_visits, points_balance, lifetime_points, businesses(name)"
              )
              .in("customer_link_id", linkIds)
          : { data: [] };

      return NextResponse.json({
        customer: {
          id: customerId,
          normalized_phone: phone,
          full_name: linksRes.data?.[0]?.full_name ?? "Walk-in Customer",
        },
        shops: (linksRes.data ?? []).map((l) => {
          const biz = Array.isArray(l.businesses)
            ? l.businesses[0]
            : l.businesses;
          return {
            id: l.id,
            businessId: l.business_id,
            businessName: biz?.name ?? "Shop",
            city: biz?.city ?? null,
            totalVisits: l.total_visits,
            totalSpent: Number(l.total_spent) || 0,
            lastVisitAt: l.last_visit_at,
          };
        }),
        orders: (salesByPhone.data ?? []).map((s) => {
          const biz = Array.isArray(s.businesses)
            ? s.businesses[0]
            : s.businesses;
          return {
            id: s.id,
            billNumber: s.bill_number,
            businessName: biz?.name ?? "Shop",
            totalAmount: Number(s.total_amount) || 0,
            paymentMethod: s.payment_method,
            paymentStatus: s.payment_status,
            soldAt: s.sold_at,
            payments: s.payments ?? [],
          };
        }),
        loyaltyCards: (cardsData ?? []).map((c) => {
          const biz = Array.isArray(c.businesses)
            ? c.businesses[0]
            : c.businesses;
          return {
            id: c.id,
            cardCode: c.card_code,
            businessName: biz?.name ?? "Shop",
            currentVisits: c.current_visits,
            pointsBalance: c.points_balance,
            lifetimePoints: c.lifetime_points,
          };
        }),
      });
    }

    const [custRes, linksRes] = await Promise.all([
      admin
        .from("customers")
        .select(
          "id, normalized_phone, marketing_opt_in, referral_code, created_at, user_profiles!customers_id_fkey(full_name, email, is_active)"
        )
        .eq("id", customerId)
        .maybeSingle(),
      admin
        .from("customer_business_links")
        .select(
          "id, business_id, phone_e164, full_name, total_visits, total_spent, last_visit_at, marketing_consent, businesses(name, city)"
        )
        .eq("customer_user_id", customerId),
    ]);

    if (!custRes.data) {
      return NextResponse.json(
        { error: "Customer not found." },
        { status: 404 }
      );
    }

    const linkIds = (linksRes.data ?? []).map((l) => l.id);
    const phone = custRes.data.normalized_phone;

    const [salesByPhone, cardsRes] = await Promise.all([
      phone
        ? admin
            .from("sales")
            .select(
              "id, bill_number, business_id, total_amount, payment_method, payment_status, sold_at, businesses(name), payments(id, amount, payment_method, reference_no, paid_at)"
            )
            .eq("customer_phone_e164", phone)
            .order("sold_at", { ascending: false })
            .limit(40)
        : Promise.resolve({ data: [] }),
      linkIds.length > 0
        ? admin
            .from("loyalty_cards")
            .select(
              "id, card_code, current_visits, points_balance, lifetime_points, businesses(name)"
            )
            .in("customer_link_id", linkIds)
        : Promise.resolve({ data: [] }),
    ]);

    return NextResponse.json({
      customer: custRes.data,
      shops: (linksRes.data ?? []).map((l) => {
        const biz = Array.isArray(l.businesses)
          ? l.businesses[0]
          : l.businesses;
        return {
          id: l.id,
          businessId: l.business_id,
          businessName: biz?.name ?? "Shop",
          city: biz?.city ?? null,
          totalVisits: l.total_visits,
          totalSpent: Number(l.total_spent) || 0,
          lastVisitAt: l.last_visit_at,
        };
      }),
      orders: (salesByPhone.data ?? []).map((s) => {
        const biz = Array.isArray(s.businesses)
          ? s.businesses[0]
          : s.businesses;
        return {
          id: s.id,
          billNumber: s.bill_number,
          businessName: biz?.name ?? "Shop",
          totalAmount: Number(s.total_amount) || 0,
          paymentMethod: s.payment_method,
          paymentStatus: s.payment_status,
          soldAt: s.sold_at,
          payments: s.payments ?? [],
        };
      }),
      loyaltyCards: (cardsRes.data ?? []).map((c) => {
        const biz = Array.isArray(c.businesses)
          ? c.businesses[0]
          : c.businesses;
        return {
          id: c.id,
          cardCode: c.card_code,
          businessName: biz?.name ?? "Shop",
          currentVisits: c.current_visits,
          pointsBalance: c.points_balance,
          lifetimePoints: c.lifetime_points,
        };
      }),
    });
  }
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
      .select(
        "id, customer_user_id, full_name, phone_e164, email, marketing_consent, total_visits, total_spent, last_visit_at, created_at"
      ),
    admin
      .from("loyalty_cards")
      .select("customer_link_id, customer_business_links(customer_user_id, phone_e164)"),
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
  const crmWalkInsByPhone = new Map<
    string,
    {
      fullName: string;
      email: string | null;
      marketingOptIn: boolean;
      shopsCount: number;
      visits: number;
      spent: number;
      lastVisit: string | null;
      createdAt: string;
    }
  >();

  const registeredPhones = new Set(
    (customersRes.data ?? [])
      .map((c) => c.normalized_phone)
      .filter((p): p is string => Boolean(p))
  );

  for (const l of linksRes.data ?? []) {
    if (l.customer_user_id) {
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
    } else if (l.phone_e164 && !registeredPhones.has(l.phone_e164)) {
      const prev = crmWalkInsByPhone.get(l.phone_e164) ?? {
        fullName: l.full_name || "Walk-in Customer",
        email: l.email ?? null,
        marketingOptIn: Boolean(l.marketing_consent),
        shopsCount: 0,
        visits: 0,
        spent: 0,
        lastVisit: null,
        createdAt: l.created_at,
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
      crmWalkInsByPhone.set(l.phone_e164, prev);
    }
  }

  const cardCounts = new Map<string, number>();
  const crmCardCounts = new Map<string, number>();
  for (const c of cardsRes.data ?? []) {
    const link = Array.isArray(c.customer_business_links)
      ? c.customer_business_links[0]
      : c.customer_business_links;
    const uid = link?.customer_user_id;
    if (uid) {
      cardCounts.set(uid, (cardCounts.get(uid) ?? 0) + 1);
    } else if (link?.phone_e164) {
      crmCardCounts.set(
        link.phone_e164,
        (crmCardCounts.get(link.phone_e164) ?? 0) + 1
      );
    }
  }

  const registeredList = (customersRes.data ?? []).map((c) => {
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
      account_type: "registered" as const,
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

  const walkInList = Array.from(crmWalkInsByPhone.entries()).map(
    ([phone, info]) => ({
      id: `crm:${phone}`,
      account_type: "shop_crm" as const,
      full_name: info.fullName,
      email: info.email,
      phone_e164: phone,
      is_active: true,
      marketing_opt_in: info.marketingOptIn,
      referral_code: null,
      shops_connected: info.shopsCount,
      total_visits: info.visits,
      total_spent: Math.round(info.spent * 100) / 100,
      loyalty_cards: crmCardCounts.get(phone) ?? 0,
      last_visit_at: info.lastVisit,
      created_at: info.createdAt,
    })
  );

  const customers = [...registeredList, ...walkInList].sort(
    (a, b) => b.total_spent - a.total_spent
  );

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
