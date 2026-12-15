import { DashboardShell } from "@/components/layout/dashboard-shell";
import {
  ExpensesPanel,
  type ExpenseRow,
} from "@/components/finance/expenses-panel";
import { Card, CardContent } from "@/components/ui/card";
import { slugifyBusinessName } from "@/lib/auth/phone";
import { requireRole } from "@/lib/auth/rbac";
import { getCategoryBlueprint } from "@/lib/business/categories";
import {
  computeFinanceSummary,
  DEFAULT_EXPENSE_CATEGORIES,
} from "@/lib/finance/metrics";
import { computeSalesProfitSummary } from "@/lib/sales/billing";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function VendorExpensesPage() {
  const user = await requireRole("business_owner");
  const primaryBusiness = user.ownedBusinesses[0] ?? null;

  if (!primaryBusiness) {
    return (
      <DashboardShell
        role="business_owner"
        userName={user.fullName}
        userEmail={user.email}
        title="Expenses & Profit Overview"
        subtitle="Track operating expenses"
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
  const [
    expensesRes,
    catRes,
    branchesRes,
    purchasesRes,
    suppliersRes,
    batchesRes,
    salesRes,
    refundsRes,
  ] = await Promise.all([
    supabase
      .from("expenses")
      .select(
        "id, title, amount, expense_date, payment_method, reference_no, expense_categories(name), business_branches(name)"
      )
      .eq("business_id", primaryBusiness.id)
      .order("expense_date", { ascending: false })
      .limit(100),
    supabase
      .from("expense_categories")
      .select("id, name")
      .eq("business_id", primaryBusiness.id)
      .order("name", { ascending: true }),
    supabase
      .from("business_branches")
      .select("id, name")
      .eq("business_id", primaryBusiness.id)
      .eq("is_active", true),
    supabase
      .from("purchases")
      .select("total_amount, paid_amount")
      .eq("business_id", primaryBusiness.id),
    supabase
      .from("suppliers")
      .select("outstanding_balance")
      .eq("business_id", primaryBusiness.id)
      .eq("is_active", true),
    supabase
      .from("product_batches")
      .select("expiry_date, purchase_cost, qty_available, qty_damaged, is_blocked")
      .eq("business_id", primaryBusiness.id),
    supabase
      .from("sales")
      .select("total_amount, discount_amount, cogs_amount, payment_status, sold_at")
      .eq("business_id", primaryBusiness.id),
    supabase
      .from("refunds")
      .select("amount, refunded_at")
      .eq("business_id", primaryBusiness.id),
  ]);

  let categories = catRes.data ?? [];
  if (!expensesRes.error && categories.length === 0) {
    const seeds = DEFAULT_EXPENSE_CATEGORIES.map((name) => ({
      business_id: primaryBusiness.id,
      name,
      slug: slugifyBusinessName(name),
    }));
    const { data: seeded } = await supabase
      .from("expense_categories")
      .upsert(seeds, { onConflict: "business_id,slug" })
      .select("id, name")
      .order("name", { ascending: true });
    categories = seeded ?? [];
  }

  const expenses: ExpenseRow[] = (expensesRes.data ?? []).map((e) => {
    const cat = Array.isArray(e.expense_categories)
      ? e.expense_categories[0]
      : e.expense_categories;
    const branch = Array.isArray(e.business_branches)
      ? e.business_branches[0]
      : e.business_branches;
    return {
      id: e.id,
      title: e.title,
      amount: Number(e.amount),
      expense_date: e.expense_date,
      payment_method: e.payment_method,
      reference_no: e.reference_no,
      category_name: cat?.name ?? "Uncategorized",
      branch_name: branch?.name ?? "Main",
    };
  });

  const summary = computeFinanceSummary({
    batches: (batchesRes.data ?? []).map((b) => ({
      expiry_date: b.expiry_date,
      purchase_cost: Number(b.purchase_cost) || 0,
      qty_available: Number(b.qty_available) || 0,
      qty_damaged: Number(b.qty_damaged) || 0,
      is_blocked: b.is_blocked,
    })),
    purchases: (purchasesRes.data ?? []).map((p) => ({
      total_amount: Number(p.total_amount) || 0,
      paid_amount: Number(p.paid_amount) || 0,
    })),
    suppliers: (suppliersRes.data ?? []).map((s) => ({
      outstanding_balance: Number(s.outstanding_balance) || 0,
    })),
    expenses: expenses.map((e) => ({
      amount: e.amount,
      category_name: e.category_name,
    })),
  });

  const salesSummary = salesRes.error
    ? null
    : computeSalesProfitSummary({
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
        operatingExpensesTotal: summary.operatingExpensesTotal,
        damagedStockLoss: summary.damagedStockLoss,
        expiredStockLoss: summary.expiredStockLoss,
      });

  const blueprint = getCategoryBlueprint(primaryBusiness.category_slug);

  return (
    <DashboardShell
      role="business_owner"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={primaryBusiness.category_name ?? "Vendor Workspace"}
      title={`${primaryBusiness.name} — Expenses & Profit Monitor`}
      subtitle="Track rent, electricity, salaries, supplier payables, and damaged/expired stock losses"
      navItems={blueprint.defaultNav}
    >
      <ExpensesPanel
        initialSummary={summary}
        salesSummary={salesSummary}
        initialExpenses={expenses}
        categories={categories}
        branches={branchesRes.data ?? []}
        migrationMissing={Boolean(expensesRes.error)}
      />
    </DashboardShell>
  );
}
