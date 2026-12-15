import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { computePurchasePaymentStatus } from "@/lib/finance/metrics";
import { getExpiryBucket } from "@/lib/inventory/metrics";
import { createClient } from "@/lib/supabase/server";
import { createPurchaseSchema } from "@/lib/validators/phase4";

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
  const [purchasesRes, suppliersRes, paymentsRes] = await Promise.all([
    supabase
      .from("purchases")
      .select(
        "id, supplier_id, branch_id, invoice_number, invoice_date, subtotal_amount, tax_amount, total_amount, paid_amount, payment_status, notes, created_at, suppliers(name)"
      )
      .eq("business_id", business.id)
      .order("invoice_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("suppliers")
      .select("id, name, contact_person, phone_e164, gstin, outstanding_balance")
      .eq("business_id", business.id)
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase
      .from("supplier_payments")
      .select("id, supplier_id, amount, payment_method, reference_no, paid_at, suppliers(name)")
      .eq("business_id", business.id)
      .order("paid_at", { ascending: false })
      .limit(20),
  ]);

  if (purchasesRes.error) {
    return NextResponse.json(
      {
        error: "Phase 4 tables are not installed yet.",
        migrationMissing: true,
      },
      { status: 503 }
    );
  }

  const purchases = (purchasesRes.data ?? []).map((p) => {
    const sup = Array.isArray(p.suppliers) ? p.suppliers[0] : p.suppliers;
    return {
      ...p,
      supplier_name: sup?.name ?? "Supplier",
    };
  });

  const payments = (paymentsRes.data ?? []).map((pay) => {
    const sup = Array.isArray(pay.suppliers) ? pay.suppliers[0] : pay.suppliers;
    return {
      ...pay,
      supplier_name: sup?.name ?? "Supplier",
    };
  });

  return NextResponse.json({
    purchases,
    suppliers: suppliersRes.data ?? [],
    payments,
  });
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

  const parsed = createPurchaseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid purchase invoice." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const supabase = await createClient();

  const { data: supplier } = await supabase
    .from("suppliers")
    .select("id, name, outstanding_balance")
    .eq("id", d.supplierId)
    .eq("business_id", business.id)
    .maybeSingle();

  if (!supplier) {
    return NextResponse.json({ error: "Supplier not found." }, { status: 404 });
  }

  // Resolve branch
  let branchId = d.branchId ?? null;
  if (!branchId) {
    const { data: primaryBranch } = await supabase
      .from("business_branches")
      .select("id")
      .eq("business_id", business.id)
      .eq("is_active", true)
      .order("is_primary", { ascending: false })
      .limit(1)
      .maybeSingle();
    branchId = primaryBranch?.id ?? null;
  }

  const subtotalAmount = d.items.reduce(
    (sum, item) => sum + item.quantity * item.unitCost,
    0
  );
  const totalAmount = Math.round((subtotalAmount + d.taxAmount) * 100) / 100;

  if (d.paidAmount > totalAmount + 0.01) {
    return NextResponse.json(
      {
        error: `Paid amount ₹${d.paidAmount} cannot exceed invoice total ₹${totalAmount}.`,
      },
      { status: 400 }
    );
  }

  // Verify every referenced product & variant belongs to this business
  const variantIds = Array.from(new Set(d.items.map((i) => i.variantId)));
  const { data: validVariants } = await supabase
    .from("product_variants")
    .select("id, product_id")
    .eq("business_id", business.id)
    .in("id", variantIds);

  const variantMap = new Map(
    (validVariants ?? []).map((v) => [v.id, v.product_id])
  );
  for (const item of d.items) {
    if (variantMap.get(item.variantId) !== item.productId) {
      return NextResponse.json(
        { error: "One or more selected product variants are invalid." },
        { status: 400 }
      );
    }
  }

  const paymentStatus = computePurchasePaymentStatus(totalAmount, d.paidAmount);

  const { data: purchase, error: purErr } = await supabase
    .from("purchases")
    .insert({
      business_id: business.id,
      branch_id: branchId,
      supplier_id: supplier.id,
      invoice_number: d.invoiceNumber,
      invoice_date: d.invoiceDate ?? new Date().toISOString().slice(0, 10),
      subtotal_amount: Math.round(subtotalAmount * 100) / 100,
      tax_amount: d.taxAmount,
      total_amount: totalAmount,
      paid_amount: d.paidAmount,
      payment_status: paymentStatus,
      notes: d.notes || null,
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (purErr || !purchase) {
    return NextResponse.json(
      { error: purErr?.message ?? "Failed to create purchase invoice." },
      { status: 500 }
    );
  }

  for (const item of d.items) {
    const isExpired = getExpiryBucket(item.expiryDate ?? null) === "expired";

    const { data: batch, error: batchErr } = await supabase
      .from("product_batches")
      .insert({
        business_id: business.id,
        branch_id: branchId,
        product_id: item.productId,
        variant_id: item.variantId,
        batch_number: item.batchNumber,
        supplier_name: supplier.name,
        expiry_date: item.expiryDate ?? null,
        purchase_cost: item.unitCost,
        mrp: item.mrp,
        selling_price: item.sellingPrice,
        qty_purchased: item.quantity,
        qty_available: item.quantity,
        is_blocked: isExpired,
      })
      .select("id")
      .single();

    if (batchErr || !batch) {
      return NextResponse.json(
        { error: batchErr?.message ?? "Failed to add stock batch from purchase." },
        { status: 500 }
      );
    }

    // Update variant's latest pricing reference
    await supabase
      .from("product_variants")
      .update({
        purchase_cost: item.unitCost,
        mrp: item.mrp,
        selling_price: item.sellingPrice,
      })
      .eq("id", item.variantId)
      .eq("business_id", business.id);

    if (item.expiryDate) {
      await supabase
        .from("products")
        .update({ track_expiry: true })
        .eq("id", item.productId)
        .eq("business_id", business.id);
    }

    await supabase.from("purchase_items").insert({
      business_id: business.id,
      purchase_id: purchase.id,
      product_id: item.productId,
      variant_id: item.variantId,
      batch_id: batch.id,
      batch_number: item.batchNumber,
      expiry_date: item.expiryDate ?? null,
      quantity: item.quantity,
      unit_cost: item.unitCost,
      line_total: Math.round(item.quantity * item.unitCost * 100) / 100,
    });

    await supabase.from("inventory_movements").insert({
      business_id: business.id,
      branch_id: branchId,
      product_id: item.productId,
      variant_id: item.variantId,
      batch_id: batch.id,
      movement_type: "purchase",
      quantity_delta: item.quantity,
      unit_cost: item.unitCost,
      reason: `Purchase Invoice ${d.invoiceNumber} (${supplier.name})`,
      actor_user_id: ctx.userId,
    });
  }

  // Record initial supplier payment if > 0 and update supplier balance
  const unpaidDelta = Math.max(0, totalAmount - d.paidAmount);
  if (d.paidAmount > 0) {
    await supabase.from("supplier_payments").insert({
      business_id: business.id,
      supplier_id: supplier.id,
      purchase_id: purchase.id,
      amount: d.paidAmount,
      payment_method: "cash",
      paid_at: d.invoiceDate ?? new Date().toISOString().slice(0, 10),
      notes: `Initial payment for invoice ${d.invoiceNumber}`,
      recorded_by: ctx.userId,
    });
  }

  const nextBalance =
    Math.round(((Number(supplier.outstanding_balance) || 0) + unpaidDelta) * 100) /
    100;
  await supabase
    .from("suppliers")
    .update({ outstanding_balance: nextBalance })
    .eq("id", supplier.id)
    .eq("business_id", business.id);

  return NextResponse.json(
    { ok: true, purchaseId: purchase.id, totalAmount },
    { status: 201 }
  );
}
