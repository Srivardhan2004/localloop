import { NextResponse } from "next/server";
import { slugifyBusinessName } from "@/lib/auth/phone";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import {
  computeFinanceSummary,
  DEFAULT_EXPENSE_CATEGORIES,
} from "@/lib/finance/metrics";
import { createClient } from "@/lib/supabase/server";
import { createExpenseSchema } from "@/lib/validators/phase4";

async function ensureDefaultExpenseCategories(
  supabase: Awaited<ReturnType<typeof createClient>>,
  businessId: string
) {
  const { data: existing } = await supabase
    .from("expense_categories")
    .select("id, name, slug")
    .eq("business_id", businessId)
    .order("name", { ascending: true });

  if (existing && existing.length > 0) {
    return existing;
  }

  const seeds = DEFAULT_EXPENSE_CATEGORIES.map((name) => ({
    business_id: businessId,
    name,
    slug: slugifyBusinessName(name),
  }));

  const { data: inserted } = await supabase
    .from("expense_categories")
    .upsert(seeds, { onConflict: "business_id,slug" })
    .select("id, name, slug")
    .order("name", { ascending: true });

  return inserted ?? [];
}

export async function GET() {
  const ctx = await getCurrentUserContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasRequiredRole(ctx.roles, "business_owner")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const business = ctx.ownedBusinesses[0];
  if (!business) {
    return NextResponse.json({ error: "Business not found." }, { status: 404 });
  }

  const supabase = await createClient();
  const [expensesRes, purchasesRes, suppliersRes, batchesRes] = await Promise.all([
    supabase
      .from("expenses")
      .select(
        "id, title, amount, expense_date, payment_method, reference_no, notes, branch_id, expense_categories(name), business_branches(name)"
      )
      .eq("business_id", business.id)
      .order("expense_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("purchases")
      .select("total_amount, paid_amount")
      .eq("business_id", business.id),
    supabase
      .from("suppliers")
      .select("outstanding_balance")
      .eq("business_id", business.id)
      .eq("is_active", true),
    supabase
      .from("product_batches")
      .select("expiry_date, purchase_cost, qty_available, qty_damaged, is_blocked")
      .eq("business_id", business.id),
  ]);

  if (expensesRes.error) {
    return NextResponse.json(
      { error: "Phase 4 tables are not installed yet.", migrationMissing: true },
      { status: 503 }
    );
  }

  const categories = await ensureDefaultExpenseCategories(supabase, business.id);

  const expenses = (expensesRes.data ?? []).map((e) => {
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
      notes: e.notes,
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

  return NextResponse.json({ categories, expenses, summary });
}

export async function POST(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasRequiredRole(ctx.roles, "business_owner")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const business = ctx.ownedBusinesses[0];
  if (!business) {
    return NextResponse.json({ error: "Business not found." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid expense entry." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const supabase = await createClient();

  const slug = slugifyBusinessName(d.categoryName);
  const { data: categoryRow, error: catErr } = await supabase
    .from("expense_categories")
    .upsert(
      { business_id: business.id, name: d.categoryName, slug },
      { onConflict: "business_id,slug" }
    )
    .select("id")
    .single();

  if (catErr || !categoryRow) {
    return NextResponse.json(
      { error: catErr?.message ?? "Failed to resolve expense category." },
      { status: 500 }
    );
  }

  const { data: expense, error: expErr } = await supabase
    .from("expenses")
    .insert({
      business_id: business.id,
      branch_id: d.branchId ?? null,
      category_id: categoryRow.id,
      title: d.title,
      amount: d.amount,
      expense_date: d.expenseDate ?? new Date().toISOString().slice(0, 10),
      payment_method: d.paymentMethod,
      reference_no: d.referenceNo || null,
      notes: d.notes || null,
      recorded_by: ctx.userId,
    })
    .select("id")
    .single();

  if (expErr || !expense) {
    return NextResponse.json(
      { error: expErr?.message ?? "Failed to record expense." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, expenseId: expense.id }, { status: 201 });
}

export async function DELETE(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasRequiredRole(ctx.roles, "business_owner")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const business = ctx.ownedBusinesses[0];
  if (!business) {
    return NextResponse.json({ error: "Business not found." }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Expense id is required." }, { status: 400 });
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("expenses")
    .delete()
    .eq("id", id)
    .eq("business_id", business.id);

  if (error) {
    return NextResponse.json(
      { error: error.message || "Failed to delete expense." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
