import { DashboardShell } from "@/components/layout/dashboard-shell";
import {
  PurchasesPanel,
  type ProductOption,
  type PurchaseView,
  type SupplierView,
} from "@/components/finance/purchases-panel";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/rbac";
import { getCategoryBlueprint } from "@/lib/business/categories";
import {
  fetchBusinessInventorySnapshot,
  getInventoryActorContext,
} from "@/lib/inventory/access";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function VendorPurchasesPage() {
  const user = await requireRole("business_owner");
  const primaryBusiness = user.ownedBusinesses[0] ?? null;

  if (!primaryBusiness) {
    return (
      <DashboardShell
        role="business_owner"
        userName={user.fullName}
        userEmail={user.email}
        title="Suppliers & Purchases"
        subtitle="Record supplier invoices"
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
  const [suppliersRes, purchasesRes, access] = await Promise.all([
    supabase
      .from("suppliers")
      .select("id, name, contact_person, phone_e164, gstin, outstanding_balance")
      .eq("business_id", primaryBusiness.id)
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase
      .from("purchases")
      .select(
        "id, supplier_id, invoice_number, invoice_date, total_amount, paid_amount, payment_status, suppliers(name)"
      )
      .eq("business_id", primaryBusiness.id)
      .order("invoice_date", { ascending: false })
      .limit(50),
    getInventoryActorContext(),
  ]);

  const snapshot = access.ok
    ? await fetchBusinessInventorySnapshot(access.actor)
    : null;

  const productOptions: ProductOption[] = (snapshot?.products ?? []).map(
    (p) => ({
      id: p.id,
      name: p.name,
      unit: p.unit,
      variants: p.variants.map((v) => ({
        id: v.id,
        variant_name: v.variant_name,
        purchase_cost: v.purchase_cost ?? 0,
        mrp: v.mrp,
        selling_price: v.selling_price,
      })),
    })
  );

  const purchases: PurchaseView[] = (purchasesRes.data ?? []).map((p) => {
    const sup = Array.isArray(p.suppliers) ? p.suppliers[0] : p.suppliers;
    return {
      id: p.id,
      supplier_id: p.supplier_id,
      supplier_name: sup?.name ?? "Supplier",
      invoice_number: p.invoice_number,
      invoice_date: p.invoice_date,
      total_amount: Number(p.total_amount),
      paid_amount: Number(p.paid_amount),
      payment_status: p.payment_status,
    };
  });

  const blueprint = getCategoryBlueprint(primaryBusiness.category_slug);

  return (
    <DashboardShell
      role="business_owner"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={primaryBusiness.category_name ?? "Vendor Workspace"}
      title={`${primaryBusiness.name} — Suppliers & Purchases`}
      subtitle="Add suppliers, record purchase invoices to auto-update stock, and track balances"
      navItems={blueprint.defaultNav}
    >
      <PurchasesPanel
        initialSuppliers={(suppliersRes.data ?? []) as SupplierView[]}
        initialPurchases={purchases}
        products={productOptions}
        branches={snapshot?.branches ?? []}
        migrationMissing={Boolean(suppliersRes.error)}
      />
    </DashboardShell>
  );
}
