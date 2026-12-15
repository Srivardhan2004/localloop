import { NextResponse } from "next/server";
import { getInventoryActorContext } from "@/lib/inventory/access";
import { createClient } from "@/lib/supabase/server";
import { addVariantSchema } from "@/lib/validators/phase3";

export async function POST(request: Request) {
  const access = await getInventoryActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canManageInventory) {
    return NextResponse.json(
      { error: "You do not have permission to manage product variants." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = addVariantSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid variant data." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const supabase = await createClient();

  const { data: product } = await supabase
    .from("products")
    .select("id")
    .eq("id", data.productId)
    .eq("business_id", access.actor.businessId)
    .maybeSingle();

  if (!product) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 });
  }

  await supabase
    .from("products")
    .update({ has_variants: true })
    .eq("id", data.productId)
    .eq("business_id", access.actor.businessId);

  const { data: variant, error: varErr } = await supabase
    .from("product_variants")
    .insert({
      business_id: access.actor.businessId,
      product_id: data.productId,
      variant_name: data.variantName,
      size: data.size || null,
      colour: data.colour || null,
      sku: data.sku || null,
      barcode: data.barcode || null,
      purchase_cost: data.purchaseCost,
      mrp: data.mrp,
      selling_price: data.sellingPrice,
    })
    .select("id")
    .single();

  if (varErr || !variant) {
    return NextResponse.json(
      { error: varErr?.message ?? "Failed to create variant." },
      { status: 500 }
    );
  }

  if (data.quantity > 0) {
    const { data: batch, error: batchErr } = await supabase
      .from("product_batches")
      .insert({
        business_id: access.actor.businessId,
        branch_id: data.branchId ?? null,
        product_id: data.productId,
        variant_id: variant.id,
        batch_number: data.batchNumber,
        purchase_cost: data.purchaseCost,
        mrp: data.mrp,
        selling_price: data.sellingPrice,
        qty_purchased: data.quantity,
        qty_available: data.quantity,
      })
      .select("id")
      .single();

    if (batchErr) {
      return NextResponse.json(
        { error: batchErr.message || "Failed to add initial variant stock." },
        { status: 500 }
      );
    }

    await supabase.from("inventory_movements").insert({
      business_id: access.actor.businessId,
      branch_id: data.branchId ?? null,
      product_id: data.productId,
      variant_id: variant.id,
      batch_id: batch.id,
      movement_type: "manual_add",
      quantity_delta: data.quantity,
      unit_cost: data.purchaseCost,
      reason: `Added variant ${data.variantName}`,
      actor_user_id: access.actor.userId,
    });
  }

  return NextResponse.json({ ok: true, variantId: variant.id }, { status: 201 });
}
