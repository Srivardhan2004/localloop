import { NextResponse } from "next/server";
import { slugifyBusinessName } from "@/lib/auth/phone";
import {
  fetchBusinessInventorySnapshot,
  getInventoryActorContext,
} from "@/lib/inventory/access";
import { getExpiryBucket } from "@/lib/inventory/metrics";
import { createClient } from "@/lib/supabase/server";
import { createProductSchema } from "@/lib/validators/phase3";

export async function GET() {
  const access = await getInventoryActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const snapshot = await fetchBusinessInventorySnapshot(access.actor);
  return NextResponse.json(snapshot);
}

export async function POST(request: Request) {
  const access = await getInventoryActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canManageInventory) {
    return NextResponse.json(
      { error: "You do not have permission to manage inventory." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid product data." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const supabase = await createClient();

  let categoryId: string | null = null;
  if (data.categoryName) {
    const slug = slugifyBusinessName(data.categoryName);
    const { data: catRow, error: catErr } = await supabase
      .from("product_categories")
      .upsert(
        {
          business_id: access.actor.businessId,
          name: data.categoryName,
          slug,
        },
        { onConflict: "business_id,slug" }
      )
      .select("id")
      .single();

    if (catErr) {
      return NextResponse.json(
        { error: catErr.message || "Failed to save product category." },
        { status: 500 }
      );
    }
    categoryId = catRow.id;
  }

  // Resolve branch (provided or primary)
  let branchId = data.branchId ?? null;
  if (!branchId) {
    const { data: primaryBranch } = await supabase
      .from("business_branches")
      .select("id")
      .eq("business_id", access.actor.businessId)
      .eq("is_active", true)
      .order("is_primary", { ascending: false })
      .limit(1)
      .maybeSingle();
    branchId = primaryBranch?.id ?? null;
  }

  const { data: product, error: prodErr } = await supabase
    .from("products")
    .insert({
      business_id: access.actor.businessId,
      category_id: categoryId,
      name: data.name,
      sku: data.sku || null,
      barcode: data.barcode || null,
      brand: data.brand || null,
      unit: data.unit,
      description: data.description || null,
      has_variants: data.hasVariants || Boolean(data.size || data.colour),
      track_expiry: data.trackExpiry || Boolean(data.expiryDate),
      low_stock_threshold: data.lowStockThreshold,
    })
    .select("id")
    .single();

  if (prodErr || !product) {
    return NextResponse.json(
      { error: prodErr?.message ?? "Failed to create product." },
      { status: 500 }
    );
  }

  const variantLabel =
    data.size || data.colour
      ? [data.size, data.colour].filter(Boolean).join(" / ")
      : data.variantName || "Standard";

  const { data: variant, error: varErr } = await supabase
    .from("product_variants")
    .insert({
      business_id: access.actor.businessId,
      product_id: product.id,
      variant_name: variantLabel,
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
    await supabase.from("products").delete().eq("id", product.id);
    return NextResponse.json(
      { error: varErr?.message ?? "Failed to create product variant." },
      { status: 500 }
    );
  }

  const isExpired = getExpiryBucket(data.expiryDate) === "expired";

  const { data: batch, error: batchErr } = await supabase
    .from("product_batches")
    .insert({
      business_id: access.actor.businessId,
      branch_id: branchId,
      product_id: product.id,
      variant_id: variant.id,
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
    await supabase.from("products").delete().eq("id", product.id);
    return NextResponse.json(
      { error: batchErr?.message ?? "Failed to create initial stock batch." },
      { status: 500 }
    );
  }

  if (data.quantity > 0) {
    await supabase.from("inventory_movements").insert({
      business_id: access.actor.businessId,
      branch_id: branchId,
      product_id: product.id,
      variant_id: variant.id,
      batch_id: batch.id,
      movement_type: "manual_add",
      quantity_delta: data.quantity,
      unit_cost: data.purchaseCost,
      reason: "Initial product stock entry",
      actor_user_id: access.actor.userId,
    });
  }

  return NextResponse.json(
    { ok: true, productId: product.id, variantId: variant.id, batchId: batch.id },
    { status: 201 }
  );
}
