import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  computeBusinessInspectionMetrics,
  computeStaffSalesPerformance,
} from "@/lib/admin/inspection";
import { SUPER_ADMIN_NAV } from "@/lib/admin/nav";
import { requireRole } from "@/lib/auth/rbac";
import { createAdminClient } from "@/lib/supabase/admin";

export const instant = false;

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

export default async function AdminBusinessFullDetailsPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const user = await requireRole("super_admin");
  const { businessId } = await params;
  const admin = createAdminClient();

  const [
    { data: business },
    { data: productRows },
    { data: batchRows },
    { data: purchaseRows },
    { data: supplierRows },
    { data: expenseRows },
    { data: salesRows },
    { data: paymentRows },
    { data: refundRows },
    { data: employeeRows },
    { data: customerLinksRows },
    { data: loyaltyCardRows },
    { data: subRows },
    { data: auditRows },
  ] = await Promise.all([
    admin
      .from("businesses")
      .select(
        "id, name, city, address, phone_e164, email, approval_status, is_active, pilot_mode, branch_count, created_at, business_categories(name, slug), user_profiles!businesses_owner_id_fkey(id, full_name, email, phone_e164)"
      )
      .eq("id", businessId)
      .maybeSingle(),
    admin
      .from("products")
      .select("id, name, sku, unit, low_stock_threshold, is_active")
      .eq("business_id", businessId)
      .order("name", { ascending: true })
      .limit(100),
    admin
      .from("product_batches")
      .select(
        "product_id, batch_number, expiry_date, purchase_cost, selling_price, qty_available, qty_damaged, is_blocked"
      )
      .eq("business_id", businessId),
    admin
      .from("purchases")
      .select("id, invoice_number, total_amount, paid_amount, purchase_date")
      .eq("business_id", businessId)
      .order("purchase_date", { ascending: false })
      .limit(50),
    admin
      .from("suppliers")
      .select("id, name, outstanding_balance, is_active")
      .eq("business_id", businessId),
    admin
      .from("expenses")
      .select("id, title, amount, expense_date, payment_method")
      .eq("business_id", businessId)
      .order("expense_date", { ascending: false })
      .limit(50),
    admin
      .from("sales")
      .select(
        "id, bill_number, customer_name, customer_phone_e164, total_amount, cogs_amount, payment_method, payment_status, cashier_user_id, sold_at"
      )
      .eq("business_id", businessId)
      .order("sold_at", { ascending: false })
      .limit(100),
    admin
      .from("payments")
      .select("id, sale_id, amount, payment_method, reference_no, paid_at")
      .eq("business_id", businessId)
      .order("paid_at", { ascending: false })
      .limit(50),
    admin
      .from("refunds")
      .select("id, amount, refunded_at")
      .eq("business_id", businessId),
    admin
      .from("business_employees")
      .select(
        "id, user_id, role_title, status, user_profiles!business_employees_user_id_fkey(full_name, email, phone_e164), business_branches(name)"
      )
      .eq("business_id", businessId),
    admin
      .from("customer_business_links")
      .select(
        "id, customer_user_id, full_name, phone_e164, email, total_visits, total_spent, last_visit_at, marketing_consent"
      )
      .eq("business_id", businessId)
      .order("total_spent", { ascending: false })
      .limit(100),
    admin
      .from("loyalty_cards")
      .select("id, customer_link_id, current_visits, points_balance")
      .eq("business_id", businessId),
    admin
      .from("subscriptions")
      .select(
        "id, plan_name, plan_code, amount_inr, status, billing_cycle, starts_at, ends_at"
      )
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .limit(5),
    admin
      .from("audit_logs")
      .select("id, action, metadata, created_at")
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .limit(15),
  ]);

  if (!business) {
    notFound();
  }

  const cat = Array.isArray(business.business_categories)
    ? business.business_categories[0]
    : business.business_categories;
  const owner = Array.isArray(business.user_profiles)
    ? business.user_profiles[0]
    : business.user_profiles;

  const financials = computeBusinessInspectionMetrics({
    batches: (batchRows ?? []).map((b) => ({
      qty_available: Number(b.qty_available) || 0,
      qty_damaged: Number(b.qty_damaged) || 0,
      purchase_cost: Number(b.purchase_cost) || 0,
      selling_price: Number(b.selling_price) || 0,
    })),
    purchases: (purchaseRows ?? []).map((p) => ({
      total_amount: Number(p.total_amount) || 0,
      paid_amount: Number(p.paid_amount) || 0,
    })),
    suppliersOutstanding: (supplierRows ?? []).reduce(
      (sum, sup) => sum + (Number(sup.outstanding_balance) || 0),
      0
    ),
    expensesTotal: (expenseRows ?? []).reduce(
      (sum, exp) => sum + (Number(exp.amount) || 0),
      0
    ),
    sales: (salesRows ?? []).map((s) => ({
      total_amount: Number(s.total_amount) || 0,
      cogs_amount: Number(s.cogs_amount) || 0,
      payment_status: s.payment_status,
    })),
    refundsTotal: (refundRows ?? []).reduce(
      (sum, rf) => sum + (Number(rf.amount) || 0),
      0
    ),
  });

  const staffInputs = (employeeRows ?? []).map((emp) => {
    const profile = Array.isArray(emp.user_profiles)
      ? emp.user_profiles[0]
      : emp.user_profiles;
    const branch = Array.isArray(emp.business_branches)
      ? emp.business_branches[0]
      : emp.business_branches;
    return {
      id: emp.id,
      userId: emp.user_id,
      fullName: profile?.full_name ?? "Staff Member",
      email: profile?.email ?? null,
      phone: profile?.phone_e164 ?? null,
      roleTitle: emp.role_title,
      status: emp.status,
      branchName: branch?.name ?? null,
    };
  });

  const staffPerformance = computeStaffSalesPerformance({
    staff: staffInputs,
    sales: (salesRows ?? []).map((s) => ({
      cashier_user_id: s.cashier_user_id ?? null,
      total_amount: Number(s.total_amount) || 0,
      payment_method: s.payment_method,
      payment_status: s.payment_status,
    })),
  });

  const stockByProduct = new Map<
    string,
    { qty: number; valueCost: number; valueSell: number }
  >();
  for (const b of batchRows ?? []) {
    const prev = stockByProduct.get(b.product_id) ?? {
      qty: 0,
      valueCost: 0,
      valueSell: 0,
    };
    const qty = Number(b.qty_available) || 0;
    prev.qty += qty;
    prev.valueCost += qty * (Number(b.purchase_cost) || 0);
    prev.valueSell += qty * (Number(b.selling_price) || 0);
    stockByProduct.set(b.product_id, prev);
  }

  return (
    <DashboardShell
      role="super_admin"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel="Super Admin Console"
      title={`${business.name} — Complete Audit View`}
      subtitle={`${cat?.name ?? "Business"} · Owner, Net Worth, Stock, Staff Sales, Orders, Payments & Customers`}
      navItems={SUPER_ADMIN_NAV}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to All Businesses
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={business.is_active ? "success" : "danger"}>
              {business.approval_status}
            </Badge>
            {business.pilot_mode && <Badge variant="info">Free Pilot</Badge>}
            <Badge variant="default">{cat?.name ?? "Uncategorized"}</Badge>
          </div>
        </div>

        {/* Owner & Business Identity */}
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Business Owner &amp; Account Profile</h2>
          </CardHeader>
          <CardContent className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-xs text-slate-500">Owner Name</p>
              <p className="font-semibold">{owner?.full_name ?? "Owner"}</p>
              <p className="text-xs text-slate-500">{owner?.email ?? "No email"}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Contact &amp; City</p>
              <p className="font-semibold">{business.phone_e164}</p>
              <p className="text-xs text-slate-500">
                {business.city ?? "City unset"} · {business.address ?? "No address"}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Branches &amp; Staff</p>
              <p className="font-semibold">
                {business.branch_count} branch(es) · {staffPerformance.length} staff
              </p>
              <p className="text-xs text-slate-500">
                Customers: {(customerLinksRows ?? []).length} · Loyalty cards:{" "}
                {(loyaltyCardRows ?? []).length}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Subscription Plan</p>
              <p className="font-semibold">
                {subRows?.[0]?.plan_name ?? "Free Pilot"}
              </p>
              <p className="text-xs text-slate-500">
                Status: {subRows?.[0]?.status ?? "pilot"}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Financial & Net Worth Overview */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader>
              <p className="text-xs font-medium uppercase text-slate-500">
                Estimated Business Net Worth
              </p>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-indigo-700 dark:text-indigo-300">
                {formatInr(financials.estimatedNetWorth)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Stock cost + Net sales - Expenses - Payables
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <p className="text-xs font-medium uppercase text-slate-500">
                Current Stock Value
              </p>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">
                {formatInr(financials.stockCostValue)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Selling value: {formatInr(financials.stockSellingValue)} (
                {financials.stockUnitsAvailable} units)
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <p className="text-xs font-medium uppercase text-slate-500">
                Net Sales &amp; Gross Profit
              </p>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                {formatInr(financials.netSalesRevenue)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {financials.billsCount} bill(s) · Gross profit:{" "}
                {formatInr(financials.grossProfit)}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <p className="text-xs font-medium uppercase text-slate-500">
                Expenses, Payables &amp; Net Profit
              </p>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">
                {formatInr(financials.estimatedNetProfit)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Expenses: {formatInr(financials.operatingExpensesTotal)} ·
                Supplier due: {formatInr(financials.supplierPayables)}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Staff Performance */}
        <Card>
          <CardHeader>
            <h2 className="font-semibold">
              Staff Roster &amp; Sales Performance ({staffPerformance.length})
            </h2>
          </CardHeader>
          <CardContent>
            {staffPerformance.length === 0 ? (
              <p className="text-xs text-slate-500">
                No employees added to this business yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                      <th className="py-2 pr-3">Staff Name</th>
                      <th className="py-2 pr-3">Role / Branch</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Bills Created</th>
                      <th className="py-2 pr-3">Total Sold</th>
                      <th className="py-2 pr-3">UPI / Cash</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staffPerformance.map((emp) => (
                      <tr
                        key={emp.id}
                        className="border-b border-slate-100 dark:border-slate-900"
                      >
                        <td className="py-2 pr-3 font-medium">
                          {emp.fullName}
                          <div className="text-[11px] text-slate-500">
                            {emp.email ?? emp.phone ?? "—"}
                          </div>
                        </td>
                        <td className="py-2 pr-3">
                          {emp.roleTitle}
                          {emp.branchName ? ` · ${emp.branchName}` : ""}
                        </td>
                        <td className="py-2 pr-3">
                          <Badge
                            variant={emp.status === "active" ? "success" : "warning"}
                          >
                            {emp.status}
                          </Badge>
                        </td>
                        <td className="py-2 pr-3">{emp.billsCount}</td>
                        <td className="py-2 pr-3 font-semibold">
                          {formatInr(emp.revenueTotal)}
                        </td>
                        <td className="py-2 pr-3 text-slate-500">
                          UPI {formatInr(emp.upiTotal)} · Cash{" "}
                          {formatInr(emp.cashTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Orders & Payments */}
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <h2 className="font-semibold">
                Recent Orders / Bills ({(salesRows ?? []).length})
              </h2>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {(salesRows ?? []).length === 0 ? (
                <p className="text-slate-500">No sales bills recorded yet.</p>
              ) : (
                (salesRows ?? []).slice(0, 15).map((sale) => (
                  <div
                    key={sale.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                  >
                    <div>
                      <p className="font-semibold">{sale.bill_number}</p>
                      <p className="text-slate-500">
                        {sale.customer_name || "Walk-in"}{" "}
                        {sale.customer_phone_e164
                          ? `(${sale.customer_phone_e164})`
                          : ""}{" "}
                        · {new Date(sale.sold_at).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">
                        {formatInr(Number(sale.total_amount) || 0)}
                      </p>
                      <p className="text-[11px] uppercase text-slate-500">
                        {sale.payment_method} · {sale.payment_status}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="font-semibold">
                Payments &amp; Receipts ({(paymentRows ?? []).length})
              </h2>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {(paymentRows ?? []).length === 0 ? (
                <p className="text-slate-500">No payment entries recorded yet.</p>
              ) : (
                (paymentRows ?? []).slice(0, 15).map((pay) => (
                  <div
                    key={pay.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                  >
                    <div>
                      <p className="font-semibold uppercase">
                        {pay.payment_method}
                      </p>
                      <p className="text-slate-500">
                        Ref: {pay.reference_no || "Direct / Cash"} ·{" "}
                        {new Date(pay.paid_at).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <p className="font-bold text-emerald-700 dark:text-emerald-300">
                      {formatInr(Number(pay.amount) || 0)}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {/* Stock & Customers */}
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <h2 className="font-semibold">
                Inventory Stock ({(productRows ?? []).length})
              </h2>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {(productRows ?? []).length === 0 ? (
                <p className="text-slate-500">No retail products recorded.</p>
              ) : (
                (productRows ?? []).slice(0, 20).map((prod) => {
                  const st = stockByProduct.get(prod.id) ?? {
                    qty: 0,
                    valueCost: 0,
                    valueSell: 0,
                  };
                  return (
                    <div
                      key={prod.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                    >
                      <div>
                        <p className="font-semibold">{prod.name}</p>
                        <p className="text-slate-500">
                          SKU: {prod.sku || "—"} · Unit: {prod.unit}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold">
                          {st.qty} {prod.unit}
                        </p>
                        <p className="text-slate-500">
                          Cost {formatInr(st.valueCost)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="font-semibold">
                Business Customers ({(customerLinksRows ?? []).length})
              </h2>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {(customerLinksRows ?? []).length === 0 ? (
                <p className="text-slate-500">No CRM customers linked yet.</p>
              ) : (
                (customerLinksRows ?? []).slice(0, 20).map((cust) => (
                  <div
                    key={cust.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                  >
                    <div>
                      <p className="font-semibold">{cust.full_name}</p>
                      <p className="text-slate-500">
                        {cust.phone_e164} · Visits: {cust.total_visits}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">
                        {formatInr(Number(cust.total_spent) || 0)}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {cust.marketing_consent ? "Opted-in" : "No promos"}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {/* Audit Logs */}
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Recent Business Audit Trail</h2>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {(auditRows ?? []).length === 0 ? (
              <p className="text-slate-500">No audit entries for this business.</p>
            ) : (
              (auditRows ?? []).map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                >
                  <span className="font-medium">{log.action}</span>
                  <span className="text-slate-500">
                    {new Date(log.created_at).toLocaleString("en-IN")}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
