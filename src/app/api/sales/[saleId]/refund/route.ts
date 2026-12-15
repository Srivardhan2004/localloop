import { NextResponse } from "next/server";
import { getExpiryBucket } from "@/lib/inventory/metrics";
import { getSalesActorContext } from "@/lib/sales/access";
import { createAdminClient } from "@/lib/supabase/admin";
import { refundSaleSchema } from "@/lib/validators/phase5";

export async function POST(
  request: Request,
  context: { params: Promise<{ saleId: string }> }
) {
  const access = await getSalesActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canBill) {
    return NextResponse.json(
      { error: "You do not have permission to process refunds." },
      { status: 403 }
    );
  }

  const { saleId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = refundSaleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid refund request." },
      { status: 400 }
    );
  }

  const { paymentMethod, reason, restock } = parsed.data;
  const admin = createAdminClient();

  const { data: sale } = await admin
    .from("sales")
    .select("id, bill_number, branch_id, total_amount, payment_status, customer_phone_e164")
    .eq("id", saleId)
    .eq("business_id", access.actor.businessId)
    .maybeSingle();

  if (!sale) {
    return NextResponse.json({ error: "Bill not found." }, { status: 404 });
  }

  if (sale.payment_status === "refunded") {
    return NextResponse.json(
      { error: "This bill has already been refunded." },
      { status: 400 }
    );
  }

  const { error: refundErr } = await admin.from("refunds").insert({
    business_id: access.actor.businessId,
    sale_id: sale.id,
    amount: Number(sale.total_amount),
    payment_method: paymentMethod,
    reason,
    restocked: restock,
    processed_by: access.actor.userId,
  });

  if (refundErr) {
    return NextResponse.json(
      { error: refundErr.message || "Failed to record refund." },
      { status: 500 }
    );
  }

  await admin
    .from("sales")
    .update({ payment_status: "refunded" })
    .eq("id", sale.id)
    .eq("business_id", access.actor.businessId);

  if (sale.customer_phone_e164) {
    try {
      const { data: cLink } = await admin
        .from("customer_business_links")
        .select("id, total_spent")
        .eq("business_id", access.actor.businessId)
        .eq("phone_e164", sale.customer_phone_e164)
        .maybeSingle();

      if (cLink) {
        const nextSpent = Math.max(
          0,
          Math.round(((Number(cLink.total_spent) || 0) - Number(sale.total_amount)) * 100) /
            100
        );
        await admin
          .from("customer_business_links")
          .update({ total_spent: nextSpent })
          .eq("id", cLink.id);
      }
    } catch {
      // Non-blocking if CRM table not present
    }
  }

  if (restock) {
    const { data: items } = await admin
      .from("sale_items")
      .select("item_type, product_id, variant_id, batch_id, quantity, unit_cost")
      .eq("sale_id", sale.id)
      .eq("business_id", access.actor.businessId);

    for (const item of items ?? []) {
      if (
        item.item_type === "product" &&
        item.batch_id &&
        item.product_id &&
        item.variant_id
      ) {
        const { data: batch } = await admin
          .from("product_batches")
          .select("id, qty_available, expiry_date, is_blocked")
          .eq("id", item.batch_id)
          .eq("business_id", access.actor.businessId)
          .maybeSingle();

        if (batch && getExpiryBucket(batch.expiry_date) !== "expired" && !batch.is_blocked) {
          const restored =
            Math.round(((Number(batch.qty_available) || 0) + Number(item.quantity)) * 100) /
            100;
          await admin
            .from("product_batches")
            .update({ qty_available: restored })
            .eq("id", batch.id)
            .eq("business_id", access.actor.businessId);

          await admin.from("inventory_movements").insert({
            business_id: access.actor.businessId,
            branch_id: sale.branch_id,
            product_id: item.product_id,
            variant_id: item.variant_id,
            batch_id: batch.id,
            movement_type: "returned",
            quantity_delta: Number(item.quantity),
            unit_cost: Number(item.unit_cost) || 0,
            reason: `Refund restock for ${sale.bill_number}: ${reason}`,
            actor_user_id: access.actor.userId,
          });
        }
      }
    }
  }

  return NextResponse.json({ ok: true });
}
