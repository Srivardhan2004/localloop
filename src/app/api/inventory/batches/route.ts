import { NextResponse } from "next/server";
import { getInventoryActorContext } from "@/lib/inventory/access";
import { getExpiryBucket } from "@/lib/inventory/metrics";
import { createClient } from "@/lib/supabase/server";
import { addBatchSchema } from "@/lib/validators/phase3";

export async function POST(request: Request) {
  const access = await getInventoryActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canManageInventory) {
    return NextResponse.json(
      { error: "You do not have permission to add stock batches." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = addBatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid batch details." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const supabase = await createClient();

  const { data: variant } = await supabase
    .from("product_variants")
    .select("id, product_id")
    .eq("id", data.variantId)
    .eq("product_id", data.productId)
    .eq("business_id", access.actor.businessId)
    .maybeSingle();

  if (!variant) {
    return NextResponse.json(
      { error: "Product variant not found for this business." },
      { status: 404 }
    );
  }

  const isExpired = getExpiryBucket(data.expiryDate) === "expired";

  const { data: batch, error: batchErr } = await supabase
    .from("product_batches")
    .insert({
      business_id: access.actor.businessId,
      branch_id: data.branchId ?? null,
      product_id: data.productId,
      variant_id: data.variantId,
      batch_number: data.batchNumber,
      supplier_name: data.supplierName || null,
      manufactured_date: data.manufacturedDate,
      expiry_date: data.expiryDate,
      purchase_cost: data.purchaseCost,
      mrp: data.mrp,
      selling_price: data.sellingPrice,
      qty_purchased: data.quantity,
      qty_available: data.quantity,
      is_blocked: isExpired,
    })
    .select("id")
    .single();

  if (batchErr || !batch) {
    return NextResponse.json(
      { error: batchErr?.message ?? "Failed to add batch." },
      { status: 500 }
    );
  }

  if (data.expiryDate) {
    await supabase
      .from("products")
      .update({ track_expiry: true })
      .eq("id", data.productId)
      .eq("business_id", access.actor.businessId);
  }

  await supabase.from("inventory_movements").insert({
    business_id: access.actor.businessId,
    branch_id: data.branchId ?? null,
    product_id: data.productId,
    variant_id: data.variantId,
    batch_id: batch.id,
    movement_type: "manual_add",
    quantity_delta: data.quantity,
    unit_cost: data.purchaseCost,
    reason: `Added batch ${data.batchNumber}`,
    actor_user_id: access.actor.userId,
  });

  return NextResponse.json({ ok: true, batchId: batch.id }, { status: 201 });
}
