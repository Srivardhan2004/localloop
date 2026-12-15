import { DashboardShell } from "@/components/layout/dashboard-shell";
import {
  LoyaltyVendorPanel,
  type CouponView,
  type LoyaltyCardSummary,
  type LoyaltyProgramView,
} from "@/components/loyalty/loyalty-vendor-panel";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/rbac";
import { getCategoryBlueprint } from "@/lib/business/categories";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function VendorLoyaltyPage() {
  const user = await requireRole("business_owner");
  const primaryBusiness = user.ownedBusinesses[0] ?? null;

  if (!primaryBusiness) {
    return (
      <DashboardShell
        role="business_owner"
        userName={user.fullName}
        userEmail={user.email}
        title="Loyalty & Coupons"
        subtitle="Configure rewards and coupons"
        navItems={[{ label: "Overview", href: "/vendor" }]}
      >
        <Card>
          <CardContent className="pt-6 pb-6 text-sm text-slate-600">
            No business profile found.
          </CardContent>
        </Card>
      </DashboardShell>
    );
  }

  const supabase = await createClient();
  const [progRes, couponsRes, cardsRes] = await Promise.all([
    supabase
      .from("loyalty_programs")
      .select("*")
      .eq("business_id", primaryBusiness.id)
      .maybeSingle(),
    supabase
      .from("coupons")
      .select("*")
      .eq("business_id", primaryBusiness.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("loyalty_cards")
      .select(
        "id, card_code, current_visits, lifetime_visits, points_balance, customer_business_links(full_name, phone_e164)"
      )
      .eq("business_id", primaryBusiness.id)
      .order("updated_at", { ascending: false })
      .limit(50),
  ]);

  const cards: LoyaltyCardSummary[] = (cardsRes.data ?? []).map((c) => {
    const link = Array.isArray(c.customer_business_links)
      ? c.customer_business_links[0]
      : c.customer_business_links;
    return {
      id: c.id,
      card_code: c.card_code,
      current_visits: c.current_visits,
      lifetime_visits: c.lifetime_visits,
      points_balance: c.points_balance,
      customer_name: link?.full_name ?? "Customer",
      customer_phone: link?.phone_e164 ?? "",
    };
  });

  const blueprint = getCategoryBlueprint(primaryBusiness.category_slug);

  return (
    <DashboardShell
      role="business_owner"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={primaryBusiness.category_name ?? "Vendor Workspace"}
      title={`${primaryBusiness.name} — Loyalty, QR & Coupons`}
      subtitle="Configure visit/points rewards, verify customer QR codes, and manage coupons"
      navItems={blueprint.defaultNav}
    >
      <LoyaltyVendorPanel
        categorySlug={primaryBusiness.category_slug}
        initialProgram={(progRes.data as LoyaltyProgramView | null) ?? null}
        initialCoupons={(couponsRes.data ?? []) as CouponView[]}
        initialCards={cards}
        migrationMissing={Boolean(progRes.error)}
      />
    </DashboardShell>
  );
}
