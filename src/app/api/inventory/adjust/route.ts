import { NextResponse } from "next/server";
import { getInventoryActorContext } from "@/lib/inventory/access";
import { createClient } from "@/lib/supabase/server";
import { stockAdjustmentSchema } from "@/lib/validators/phase3";

export async function POST(request: Request) {
  const access = await getInventoryActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canManageInventory) {
    return NextResponse.json(
      { error: "You do not have permission to adjust inventory." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = stockAdjustmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid stock adjustment." },
      { status: 400 }
    );
  }

  const { batchId, movementType, quantity, reason } = parsed.data;
  const supabase = await createClient();

  const { data: batch, error: fetchErr } = await supabase
    .from("product_batches")
    .select(
      "id, branch_id, product_id, variant_id, purchase_cost, qty_purchased, qty_available, qty_damaged, qty_returned, is_blocked"
    )
    .eq("id", batchId)
    .eq("business_id", access.actor.businessId)
    .maybeSingle();

  if (fetchErr || !batch) {
    return NextResponse.json({ error: "Batch not found." }, { status: 404 });
  }

  const currentAvail = Number(batch.qty_available) || 0;
  const isAddition =
    movementType === "manual_add" || movementType === "adjustment_add";

  if (!isAddition && quantity > currentAvail) {
    return NextResponse.json(
      {
        error: `Cannot deduct ${quantity}; only ${currentAvail} available in this batch.`,
      },
      { status: 400 }
    );
  }

  const delta = isAddition ? quantity : -quantity;
  const nextAvailable = currentAvail + delta;
  const patch: Record<string, unknown> = {
    qty_available: nextAvailable,
  };

  if (movementType === "manual_add") {
    patch.qty_purchased = (Number(batch.qty_purchased) || 0) + quantity;
  } else if (movementType === "damaged") {
    patch.qty_damaged = (Number(batch.qty_damaged) || 0) + quantity;
  } else if (movementType === "returned") {
    patch.qty_returned = (Number(batch.qty_returned) || 0) + quantity;
  } else if (movementType === "expired_writeoff") {
    patch.is_blocked = true;
  }

  const { error: updErr } = await supabase
    .from("product_batches")
    .update(patch)
    .eq("id", batch.id)
    .eq("business_id", access.actor.businessId);

  if (updErr) {
    return NextResponse.json(
      { error: updErr.message || "Failed to update batch stock." },
      { status: 500 }
    );
  }

  await supabase.from("inventory_movements").insert({
    business_id: access.actor.businessId,
    branch_id: batch.branch_id,
    product_id: batch.product_id,
    variant_id: batch.variant_id,
    batch_id: batch.id,
    movement_type: movementType,
    quantity_delta: delta,
    unit_cost: Number(batch.purchase_cost) || 0,
    reason: reason || movementType.replace(/_/g, " "),
    actor_user_id: access.actor.userId,
  });

  return NextResponse.json({ ok: true, qtyAvailable: nextAvailable });
}
