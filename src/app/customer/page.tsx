import { AccountDataControlsCard } from "@/components/account/account-danger-card";
import { CustomerBookingsPanel } from "@/components/customer/customer-bookings-panel";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import {
  CustomerPortalPanel,
  type CustomerAvailableCoupon,
  type CustomerDueBillItem,
  type CustomerLoyaltyCardView,
  type CustomerNotificationRow,
  type CustomerPurchaseRow,
  type CustomerShopLink,
  type ParticipatingBusiness,
} from "@/components/customer/customer-portal-panel";
import { requireRole } from "@/lib/auth/rbac";
import { signLoyaltyQrToken } from "@/lib/loyalty/qr";
import { ensureLoyaltyCardForLink } from "@/lib/loyalty/service";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function CustomerDashboardPage() {
  const user = await requireRole("customer");
  const supabase = await createClient();
  const admin = createAdminClient();

  const { data: customerRecord } = await supabase
    .from("customers")
    .select("normalized_phone, marketing_opt_in, referral_code")
    .eq("id", user.userId)
    .maybeSingle();

  if (!customerRecord && user.phoneE164) {
    try {
      await admin.from("customers").upsert({
        id: user.userId,
        normalized_phone: user.phoneE164,
        marketing_opt_in: false,
        referral_code: `LL-${user.userId.slice(0, 6).toUpperCase()}`,
      });
    } catch {
      // Non-blocking fallback
    }
  }

  const phone = customerRecord?.normalized_phone ?? user.phoneE164 ?? null;

  if (phone) {
    try {
      await admin
        .from("customer_business_links")
        .update({ customer_user_id: user.userId })
        .eq("phone_e164", phone)
        .is("customer_user_id", null);
    } catch {
      // Non-blocking
    }
  }

  const [linksRes, approvedBizRes] = await Promise.all([
    supabase
      .from("customer_business_links")
      .select(
        "id, business_id, total_visits, total_spent, last_visit_at, marketing_consent, whatsapp_consent, is_favourite, businesses(name, city, business_categories(name))"
      )
      .eq("customer_user_id", user.userId)
      .order("last_visit_at", { ascending: false, nullsFirst: false }),
    supabase
      .from("businesses")
      .select("id, name, city, business_categories(name)")
      .eq("approval_status", "approved")
      .eq("is_active", true)
      .order("name", { ascending: true })
      .limit(25),
  ]);

  const links: CustomerShopLink[] = (linksRes.data ?? []).map((l) => {
    const biz = Array.isArray(l.businesses) ? l.businesses[0] : l.businesses;
    const cat = biz?.business_categories
      ? Array.isArray(biz.business_categories)
        ? biz.business_categories[0]
        : biz.business_categories
      : null;
    return {
      id: l.id,
      business_id: l.business_id,
      business_name: biz?.name ?? "Local Business",
      category_name: cat?.name ?? "Local Store",
      city: biz?.city ?? null,
      total_visits: l.total_visits,
      total_spent: Number(l.total_spent) || 0,
      last_visit_at: l.last_visit_at,
      marketing_consent: l.marketing_consent,
      whatsapp_consent: l.whatsapp_consent,
      is_favourite: l.is_favourite,
    };
  });

  // Load loyalty cards & coupons across connected businesses
  const loyaltyCards: CustomerLoyaltyCardView[] = [];
  const availableCoupons: CustomerAvailableCoupon[] = [];

  if (links.length > 0) {
    try {
      const bizIds = links.map((l) => l.business_id);
      const [{ data: progRows }, { data: couponRows }] = await Promise.all([
        admin
          .from("loyalty_programs")
          .select("*")
          .in("business_id", bizIds)
          .eq("is_active", true),
        admin
          .from("coupons")
          .select("*")
          .in("business_id", bizIds)
          .eq("is_active", true),
      ]);

      const progByBiz = new Map((progRows ?? []).map((p) => [p.business_id, p]));
      const bizNameMap = new Map(links.map((l) => [l.business_id, l.business_name]));

      for (const link of links) {
        const prog = progByBiz.get(link.business_id);
        if (!prog) continue;
        const card = await ensureLoyaltyCardForLink({
          businessId: link.business_id,
          customerLinkId: link.id,
          programId: prog.id,
        });
        if (!card) continue;

        const { data: rwRows } = await admin
          .from("rewards")
          .select("id, title")
          .eq("card_id", card.id)
          .eq("status", "available");

        const targetValue =
          prog.program_type === "visit_based"
            ? Number(prog.visits_required)
            : prog.program_type === "points_based"
              ? Number(prog.points_to_redeem)
              : Number(prog.spend_milestone_amount);

        const currentValue =
          prog.program_type === "visit_based"
            ? Number(card.current_visits)
            : Number(card.points_balance);

        loyaltyCards.push({
          id: card.id,
          business_name: link.business_name,
          program_name: prog.name,
          program_type: prog.program_type,
          reward_title: prog.reward_title,
          target_value: targetValue,
          current_value: currentValue,
          card_code: card.card_code,
          qr_token: signLoyaltyQrToken(card.card_code, link.business_id),
          available_rewards: rwRows ?? [],
        });
      }

      for (const c of couponRows ?? []) {
        availableCoupons.push({
          id: c.id,
          business_name: bizNameMap.get(c.business_id) ?? "LocalLoop Shop",
          code: c.code,
          title: c.title,
          discount_type: c.discount_type,
          discount_value: Number(c.discount_value),
          min_order_amount: Number(c.min_order_amount),
        });
      }
    } catch {
      // Non-blocking if Phase 7 SQL hasn't been applied yet
    }
  }

  let purchases: CustomerPurchaseRow[] = [];
  const dueBills: CustomerDueBillItem[] = [];
  if (phone) {
    const { data: saleRows } = await admin
      .from("sales")
      .select(
        "id, business_id, bill_number, total_amount, discount_amount, payment_method, payment_status, sold_at, payments(amount), businesses(name)"
      )
      .eq("customer_phone_e164", phone)
      .order("sold_at", { ascending: false })
      .limit(30);

    const bizIdsFromSales = Array.from(
      new Set((saleRows ?? []).map((s) => s.business_id).filter(Boolean))
    );
    const upiSettingsMap = new Map<
      string,
      { upiId: string | null; qrImage: string | null }
    >();
    if (bizIdsFromSales.length > 0) {
      const { data: settingsRows } = await admin
        .from("business_settings")
        .select("business_id, enabled_modules")
        .in("business_id", bizIdsFromSales);
      for (const st of settingsRows ?? []) {
        const mods = (st.enabled_modules as Record<string, unknown> | null) ?? {};
        upiSettingsMap.set(st.business_id, {
          upiId: typeof mods.upi_id === "string" ? mods.upi_id : null,
          qrImage:
            typeof mods.upi_qr_image === "string" ? mods.upi_qr_image : null,
        });
      }
    }

    purchases = (saleRows ?? []).map((s) => {
      const biz = Array.isArray(s.businesses) ? s.businesses[0] : s.businesses;
      const totalAmt = Number(s.total_amount) || 0;
      const rawPays = Array.isArray(s.payments) ? s.payments : [];
      const paidAmt =
        Math.round(
          rawPays.reduce((sum, p) => sum + (Number(p.amount) || 0), 0) * 100
        ) / 100;
      const dueAmt =
        s.payment_status === "refunded"
          ? 0
          : Math.max(0, Math.round((totalAmt - paidAmt) * 100) / 100);

      if (dueAmt > 0.009) {
        const upi = upiSettingsMap.get(s.business_id);
        dueBills.push({
          saleId: s.id,
          businessName: biz?.name ?? "LocalLoop Shop",
          billNumber: s.bill_number,
          totalAmount: totalAmt,
          paidAmount: paidAmt,
          dueAmount: dueAmt,
          soldAt: s.sold_at,
          shopUpiId: upi?.upiId ?? null,
          shopQrImage: upi?.qrImage ?? null,
        });
      }

      return {
        id: s.id,
        bill_number: s.bill_number,
        business_name: biz?.name ?? "LocalLoop Shop",
        total_amount: totalAmt,
        paid_amount: paidAmt,
        due_amount: dueAmt,
        discount_amount: Number(s.discount_amount) || 0,
        payment_method: s.payment_method,
        sold_at: s.sold_at,
      };
    });
  }

  const participatingBusinesses: ParticipatingBusiness[] = (
    approvedBizRes.data ?? []
  ).map((b) => {
    const cat = Array.isArray(b.business_categories)
      ? b.business_categories[0]
      : b.business_categories;
    return {
      id: b.id,
      name: b.name,
      city: b.city,
      category_name: cat?.name ?? "Local Business",
    };
  });

  let notifications: CustomerNotificationRow[] = [];
  if (links.length > 0) {
    try {
      const linkIds = links.map((l) => l.id);
      const { data: notifRows } = await admin
        .from("notifications")
        .select(
          "id, business_id, customer_link_id, notification_type, title, body, coupon_code, is_read, created_at, businesses(name)"
        )
        .in("customer_link_id", linkIds)
        .order("created_at", { ascending: false })
        .limit(30);

      notifications = (notifRows ?? []).map((n) => {
        const biz = Array.isArray(n.businesses)
          ? n.businesses[0]
          : n.businesses;
        return {
          id: n.id,
          business_id: n.business_id,
          customer_link_id: n.customer_link_id,
          business_name: biz?.name ?? "LocalLoop Shop",
          notification_type: n.notification_type,
          title: n.title,
          body: n.body,
          coupon_code: n.coupon_code,
          is_read: n.is_read,
          created_at: n.created_at,
        };
      });
    } catch {
      // Non-blocking if Phase 9 SQL hasn't been applied yet
    }
  }

  return (
    <DashboardShell
      role="customer"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel="Customer Portal"
      title="My LocalLoop Wallet & Loyalty Cards"
      subtitle="Access your digital QR cards, unlocked rewards, coupons, and purchase history"
      navItems={[
        { label: "Wallet & QR Cards", href: "/customer" },
      ]}
    >
      <CustomerPortalPanel
        phone={phone}
        referralCode={customerRecord?.referral_code ?? null}
        initialLinks={links}
        loyaltyCards={loyaltyCards}
        availableCoupons={availableCoupons}
        notifications={notifications}
        purchases={purchases}
        dueBills={dueBills}
        participatingBusinesses={participatingBusinesses}
      />
      <div className="mt-6">
        <CustomerBookingsPanel hasPhone={Boolean(phone)} />
      </div>
      <div className="mt-6">
        <AccountDataControlsCard allowExport={false} />
      </div>
    </DashboardShell>
  );
}
