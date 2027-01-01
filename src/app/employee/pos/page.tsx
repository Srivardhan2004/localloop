import Link from "next/link";
import { Lock } from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import {
  PosPanel,
  type PosSellableItem,
  type SaleHistoryRow,
} from "@/components/sales/pos-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/rbac";
import { getPermittedEmployeeTiles } from "@/lib/business/categories";
import {
  fetchBusinessInventorySnapshot,
  getInventoryActorContext,
} from "@/lib/inventory/access";
import { computeSalesProfitSummary } from "@/lib/sales/billing";
import { createAdminClient } from "@/lib/supabase/admin";

export const instant = false;

export default async function EmployeePosPage() {
  const user = await requireRole("business_employee");
  const assignment = user.employeeAssignments[0] ?? null;

  const permittedTiles = assignment
    ? getPermittedEmployeeTiles(assignment.permissions, assignment.category_slug)
    : [];

  const navItems = [
    { label: "Overview", href: "/employee" },
    ...permittedTiles.map((t) => ({
      label: t.title,
      href: t.href ?? "/employee",
      phaseNote: t.phaseNote,
    })),
  ];

  if (
    !assignment ||
    assignment.status !== "active" ||
    !assignment.permissions?.can_bill
  ) {
    return (
      <DashboardShell
        role="business_employee"
        userName={user.fullName}
        userEmail={user.email}
        portalLabel="Staff Portal"
        title="POS Billing Restricted"
        subtitle="Permission check"
        navItems={navItems}
      >
        <Card>
          <CardContent className="flex items-center justify-between gap-4 pt-6 pb-6 text-sm">
            <div className="flex items-center gap-2.5">
              <Lock className="h-5 w-5 text-rose-600" />
              <span>
                You do not have the <code>can_bill</code> permission enabled for
                this business.
              </span>
            </div>
            <Link href="/employee">
              <Button variant="outline" size="sm">
                Back to overview
              </Button>
            </Link>
          </CardContent>
        </Card>
      </DashboardShell>
    );
  }

  const supabase = createAdminClient();
  const [invAccess, salesRes, refundsRes, settingsRes] = await Promise.all([
    getInventoryActorContext(),
    supabase
      .from("sales")
      .select(
        "id, bill_number, customer_name, customer_phone_e164, subtotal_amount, discount_amount, tax_amount, total_amount, payment_method, payment_status, sold_at, sale_items(id, item_type, item_name, unit, quantity, unit_price, line_total)"
      )
      .eq("business_id", assignment.business_id)
      .order("sold_at", { ascending: false })
      .limit(30),
    supabase
      .from("refunds")
      .select("amount, refunded_at")
      .eq("business_id", assignment.business_id),
    supabase
      .from("business_settings")
      .select("tax_enabled, enabled_modules")
      .eq("business_id", assignment.business_id)
      .maybeSingle(),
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
      cogs_amount: 0,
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

  const empModules =
    (settingsRes.data?.enabled_modules as Record<string, unknown> | null) ??
    null;
  const ownerUpiId =
    typeof empModules?.upi_id === "string" ? empModules.upi_id : null;
  const ownerQrImage =
    typeof empModules?.upi_qr_image === "string"
      ? empModules.upi_qr_image
      : null;

  return (
    <DashboardShell
      role="business_employee"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={assignment.category_name ?? "Staff Portal"}
      title={`${assignment.business_name} · Staff Billing`}
      subtitle="Create bills, print receipts, and record Cash/UPI/Card payments"
      navItems={navItems}
    >
      <PosPanel
        businessName={assignment.business_name}
        ownerUpiId={ownerUpiId}
        ownerQrImage={ownerQrImage}
        isOwner={false}
        sellableItems={sellableItems}
        initialSales={sales}
        initialSummary={summary}
        taxEnabled={Boolean(settingsRes.data?.tax_enabled)}
        branches={invSnapshot?.branches ?? []}
        migrationMissing={Boolean(salesRes.error)}
      />
    </DashboardShell>
  );
}
