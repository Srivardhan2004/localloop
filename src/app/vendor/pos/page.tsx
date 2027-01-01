import { DashboardShell } from "@/components/layout/dashboard-shell";
import {
  PosPanel,
  type PosSellableItem,
  type SaleHistoryRow,
} from "@/components/sales/pos-panel";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/rbac";
import { getCategoryBlueprint } from "@/lib/business/categories";
import {
  fetchBusinessInventorySnapshot,
  getInventoryActorContext,
} from "@/lib/inventory/access";
import { computeSalesProfitSummary } from "@/lib/sales/billing";
import { createAdminClient } from "@/lib/supabase/admin";

export const instant = false;

export default async function VendorPosPage() {
  const user = await requireRole("business_owner");
  const primaryBusiness = user.ownedBusinesses[0] ?? null;

  if (!primaryBusiness) {
    return (
      <DashboardShell
        role="business_owner"
        userName={user.fullName}
        userEmail={user.email}
        title="POS Billing"
        subtitle="Create bills and receipts"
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

  const supabase = createAdminClient();
  const [invAccess, salesRes, refundsRes] = await Promise.all([
    getInventoryActorContext(),
    supabase
      .from("sales")
      .select(
        "id, bill_number, customer_name, customer_phone_e164, subtotal_amount, discount_amount, tax_amount, total_amount, cogs_amount, payment_method, payment_status, sold_at, sale_items(id, item_type, item_name, unit, quantity, unit_price, line_total)"
      )
      .eq("business_id", primaryBusiness.id)
      .order("sold_at", { ascending: false })
      .limit(50),
    supabase
      .from("refunds")
      .select("amount, refunded_at")
      .eq("business_id", primaryBusiness.id),
  ]);

  const invSnapshot = invAccess.ok
    ? await fetchBusinessInventorySnapshot(invAccess.actor)
    : null;

  const sellableItems: PosSellableItem[] = [];
  for (const prod of invSnapshot?.products ?? []) {
    for (const v of prod.variants) {
      const fefoBatch = prod.batches.find(
        (b) =>
          b.variant_id === v.id &&
          !b.is_blocked &&
          b.expiry_bucket !== "expired" &&
          b.qty_available > 0
      );
      sellableItems.push({
        productId: prod.id,
        variantId: v.id,
        productName: prod.name,
        variantName: v.variant_name,
        sku: v.sku ?? prod.sku,
        barcode: v.barcode ?? prod.barcode,
        unit: prod.unit,
        sellingPrice: fefoBatch ? fefoBatch.selling_price : v.selling_price,
        clearancePrice:
          fefoBatch?.clearance_approved && fefoBatch.clearance_price !== null
            ? fefoBatch.clearance_price
            : null,
        availableQty: v.available_qty,
      });
    }
  }

  const sales = (salesRes.data ?? []).map((s) => ({
    ...s,
    subtotal_amount: Number(s.subtotal_amount),
    discount_amount: Number(s.discount_amount),
    tax_amount: Number(s.tax_amount),
    total_amount: Number(s.total_amount),
  })) as SaleHistoryRow[];

  const summary = computeSalesProfitSummary({
    sales: (salesRes.data ?? []).map((s) => ({
      total_amount: Number(s.total_amount) || 0,
      discount_amount: Number(s.discount_amount) || 0,
      cogs_amount: Number(s.cogs_amount) || 0,
      payment_status: s.payment_status,
      sold_at: s.sold_at,
    })),
    refunds: (refundsRes.data ?? []).map((r) => ({
      amount: Number(r.amount) || 0,
      refunded_at: r.refunded_at,
    })),
    operatingExpensesTotal: 0,
    damagedStockLoss: 0,
    expiredStockLoss: 0,
  });

  const blueprint = getCategoryBlueprint(primaryBusiness.category_slug);

  return (
    <DashboardShell
      role="business_owner"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={primaryBusiness.category_name ?? "Vendor Workspace"}
      title={`${primaryBusiness.name} — POS Billing & Receipts`}
      subtitle="Bill retail products in FEFO order or services, record Cash/UPI/Card, and issue refunds"
      navItems={blueprint.defaultNav}
    >
      <PosPanel
        businessName={primaryBusiness.name}
        ownerUpiId={primaryBusiness.settings?.upi_id ?? null}
        ownerQrImage={primaryBusiness.settings?.upi_qr_image ?? null}
        isOwner={true}
        sellableItems={sellableItems}
        initialSales={sales}
        initialSummary={summary}
        taxEnabled={Boolean(primaryBusiness.settings?.tax_enabled)}
        branches={invSnapshot?.branches ?? []}
        migrationMissing={Boolean(salesRes.error)}
      />
    </DashboardShell>
  );
}
