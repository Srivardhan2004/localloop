import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { computePurchasePaymentStatus } from "@/lib/finance/metrics";
import { createClient } from "@/lib/supabase/server";
import { recordSupplierPaymentSchema } from "@/lib/validators/phase4";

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

  const parsed = recordSupplierPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payment data." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const supabase = await createClient();

  const { data: supplier } = await supabase
    .from("suppliers")
    .select("id, outstanding_balance")
    .eq("id", d.supplierId)
    .eq("business_id", business.id)
    .maybeSingle();

  if (!supplier) {
    return NextResponse.json({ error: "Supplier not found." }, { status: 404 });
  }

  const currentBalance = Number(supplier.outstanding_balance) || 0;
  if (d.amount > currentBalance + 0.01) {
    return NextResponse.json(
      {
        error: `Payment amount ₹${d.amount} exceeds outstanding supplier balance ₹${currentBalance}.`,
      },
      { status: 400 }
    );
  }

  if (d.purchaseId) {
    const { data: invoice } = await supabase
      .from("purchases")
      .select("id, total_amount, paid_amount")
      .eq("id", d.purchaseId)
      .eq("business_id", business.id)
      .eq("supplier_id", supplier.id)
      .maybeSingle();

    if (!invoice) {
      return NextResponse.json(
        { error: "Purchase invoice not found for this supplier." },
        { status: 404 }
      );
    }

    const total = Number(invoice.total_amount) || 0;
    const nextPaid = Math.min(total, (Number(invoice.paid_amount) || 0) + d.amount);
    const nextStatus = computePurchasePaymentStatus(total, nextPaid);

    await supabase
      .from("purchases")
      .update({ paid_amount: nextPaid, payment_status: nextStatus })
      .eq("id", invoice.id)
      .eq("business_id", business.id);
  }

  const { error: payErr } = await supabase.from("supplier_payments").insert({
    business_id: business.id,
    supplier_id: supplier.id,
    purchase_id: d.purchaseId ?? null,
    amount: d.amount,
    payment_method: d.paymentMethod,
    reference_no: d.referenceNo || null,
    paid_at: d.paidAt ?? new Date().toISOString().slice(0, 10),
    notes: d.notes || null,
    recorded_by: ctx.userId,
  });

  if (payErr) {
    return NextResponse.json(
      { error: payErr.message || "Failed to record supplier payment." },
      { status: 500 }
    );
  }

  const nextBalance = Math.max(0, Math.round((currentBalance - d.amount) * 100) / 100);
  await supabase
    .from("suppliers")
    .update({ outstanding_balance: nextBalance })
    .eq("id", supplier.id)
    .eq("business_id", business.id);

  return NextResponse.json({ ok: true, outstandingBalance: nextBalance }, { status: 201 });
}
