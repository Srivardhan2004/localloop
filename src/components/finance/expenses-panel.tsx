"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { FinanceSummary } from "@/lib/finance/metrics";
import type { SalesProfitSummary } from "@/lib/sales/billing";

export interface ExpenseRow {
  id: string;
  title: string;
  amount: number;
  expense_date: string;
  payment_method: string;
  reference_no: string | null;
  category_name: string;
  branch_name: string;
}

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function ExpensesPanel({
  initialSummary,
  salesSummary,
  initialExpenses,
  categories,
  branches,
  migrationMissing = false,
}: {
  initialSummary: FinanceSummary;
  salesSummary?: SalesProfitSummary | null;
  initialExpenses: ExpenseRow[];
  categories: Array<{ id: string; name: string }>;
  branches: Array<{ id: string; name: string }>;
  migrationMissing?: boolean;
}) {
  const router = useRouter();
  const [summary, setSummary] = useState<FinanceSummary>(initialSummary);
  const [expenses, setExpenses] = useState<ExpenseRow[]>(initialExpenses);

  const [title, setTitle] = useState("");
  const [categoryName, setCategoryName] = useState(
    categories[0]?.name ?? "Rent"
  );
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [paymentMethod, setPaymentMethod] = useState<
    "cash" | "upi" | "bank_transfer" | "card" | "other"
  >("cash");
  const [notes, setNotes] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function refreshExpenses() {
    const res = await fetch("/api/vendor/expenses");
    if (res.ok) {
      const data = (await res.json()) as {
        expenses?: ExpenseRow[];
        summary?: FinanceSummary;
      };
      if (data.expenses) setExpenses(data.expenses);
      if (data.summary) setSummary(data.summary);
    }
    router.refresh();
  }

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      const res = await fetch("/api/vendor/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          categoryName,
          branchId: branchId || null,
          amount: Number(amount) || 0,
          expenseDate,
          paymentMethod,
          notes,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to record expense.");
        return;
      }

      setTitle("");
      setAmount("");
      setNotes("");
      setMessage("Expense recorded.");
      await refreshExpenses();
    } catch {
      setError("Network error recording expense.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    const res = await fetch(`/api/vendor/expenses?id=${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await refreshExpenses();
    } else {
      const d = (await res.json()) as { error?: string };
      setError(d.error ?? "Failed to delete expense.");
    }
  }

  if (migrationMissing) {
    return (
      <Card className="border-amber-200 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/30">
        <CardContent className="pt-6 pb-6 text-sm text-amber-900 dark:text-amber-200">
          Phase 4 expense tables are not installed yet. Run{" "}
          <code>supabase/migrations/0004_phase4_purchases_expenses.sql</code> in
          your Supabase SQL Editor.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Sales & Net Profit Statement */}
      {salesSummary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader>
              <p className="text-xs font-medium uppercase text-slate-500">
                Net Sales Revenue
              </p>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">
                {formatInr(salesSummary.netSalesRevenue)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Discounts: {formatInr(salesSummary.discountsGiven)} · Refunds:{" "}
                {formatInr(salesSummary.refundsTotal)}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <p className="text-xs font-medium uppercase text-slate-500">
                Cost of Goods Sold (COGS)
              </p>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{formatInr(salesSummary.cogs)}</p>
              <p className="mt-1 text-xs text-slate-500">
                Attributable cost of sold batches
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <p className="text-xs font-medium uppercase text-slate-500">
                Gross Profit
              </p>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-indigo-600">
                {formatInr(salesSummary.grossProfit)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Sales Revenue minus COGS
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <p className="text-xs font-medium uppercase text-slate-500">
                Estimated Net Profit
              </p>
            </CardHeader>
            <CardContent>
              <p
                className={`text-2xl font-bold ${
                  salesSummary.estimatedNetProfit >= 0
                    ? "text-emerald-600"
                    : "text-rose-600"
                }`}
              >
                {formatInr(salesSummary.estimatedNetProfit)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Gross Profit minus Expenses & Stock Losses
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Financial & Loss Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Purchase Invoices
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {formatInr(summary.totalPurchaseInvoices)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Paid: {formatInr(summary.totalPaidOnInvoices)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Supplier Payables
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-amber-600">
              {formatInr(summary.supplierOutstanding)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Unpaid balances</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Stock Value at Cost
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {formatInr(summary.currentInventoryAtCost)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Sellable inventory</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Operating Expenses
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-rose-600">
              {formatInr(summary.operatingExpensesTotal)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Rent, salaries, power, etc.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Stock Losses
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {formatInr(summary.damagedStockLoss + summary.expiredStockLoss)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Damaged {formatInr(summary.damagedStockLoss)} · Expired{" "}
              {formatInr(summary.expiredStockLoss)}
            </p>
          </CardContent>
        </Card>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Record Expense */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <h2 className="font-semibold">Record Operating Expense</h2>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddExpense} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <Input
                  placeholder="Expense title (e.g. Shop Rent Dec)"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
                <select
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <Input
                  type="number"
                  min="1"
                  step="0.01"
                  placeholder="Amount ₹"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <Input
                  type="date"
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  required
                />
                <select
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as typeof paymentMethod)
                  }
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="card">Card</option>
                  <option value="other">Other</option>
                </select>
                <select
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <Button type="submit" disabled={busy}>
                  <Plus className="h-4 w-4" />
                  Add Expense
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Category Breakdown */}
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Expenses by Category</h2>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {summary.expensesByCategory.length === 0 ? (
              <p className="text-xs text-slate-500">No expenses recorded yet.</p>
            ) : (
              summary.expensesByCategory.map((item) => (
                <div
                  key={item.category}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950"
                >
                  <span className="text-xs font-medium">{item.category}</span>
                  <span className="text-xs font-bold">
                    {formatInr(item.total)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Expense Ledger */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Expense Ledger ({expenses.length})</h2>
        </CardHeader>
        <CardContent className="space-y-2">
          {expenses.length === 0 ? (
            <p className="text-sm text-slate-500">
              No operating expenses recorded yet.
            </p>
          ) : (
            expenses.map((exp) => (
              <div
                key={exp.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{exp.title}</span>
                    <Badge variant="default">{exp.category_name}</Badge>
                  </div>
                  <p className="text-xs text-slate-500">
                    {exp.expense_date} · {exp.payment_method.toUpperCase()} ·{" "}
                    {exp.branch_name}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold">{formatInr(exp.amount)}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleDelete(exp.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
