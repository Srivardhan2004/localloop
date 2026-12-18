import { NextResponse } from "next/server";
import { slugifyBusinessName } from "@/lib/auth/phone";
import { getInventoryActorContext } from "@/lib/inventory/access";
import { getExpiryBucket } from "@/lib/inventory/metrics";
import { createClient } from "@/lib/supabase/server";
import { bulkImportSchema } from "@/lib/validators/phase3";

export async function POST(request: Request) {
  const access = await getInventoryActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canManageInventory) {
    return NextResponse.json(
      { error: "You do not have permission to import products." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = bulkImportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid import data." },
      { status: 400 }
    );
  }

  const { items } = parsed.data;
  const supabase = await createClient();

  let branchId = parsed.data.branchId ?? null;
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

  const categoryCache = new Map<string, string>();
  const uniqueCategoryEntries = new Map<string, string>();
  for (const item of items) {
    if (item.category) {
      const catSlug = slugifyBusinessName(item.category);
      if (!uniqueCategoryEntries.has(catSlug)) {
        uniqueCategoryEntries.set(catSlug, item.category);
      }
    }
  }

  if (uniqueCategoryEntries.size > 0) {
    const catUpserts = Array.from(uniqueCategoryEntries.entries()).map(
      ([catSlug, name]) => ({
        business_id: access.actor.businessId,
        name,
        slug: catSlug,
      })
    );
    const { data: catRows, error: catErr } = await supabase
      .from("product_categories")
      .upsert(catUpserts, { onConflict: "business_id,slug" })
      .select("id, slug");

    if (catErr) {
      return NextResponse.json(
        { error: catErr.message || "Failed to prepare product categories." },
        { status: 500 }
      );
    }
    for (const c of catRows ?? []) {
      categoryCache.set(c.slug, c.id);
    }
  }

  const productPayloads = items.map((item) => ({
    business_id: access.actor.businessId,
    category_id: item.category
      ? categoryCache.get(slugifyBusinessName(item.category)) ?? null
      : null,
    name: item.name,
    sku: item.sku || null,
    barcode: item.barcode || null,
    brand: item.brand || null,
    unit: item.unit || "pcs",
    has_variants: Boolean(item.size || item.colour),
    track_expiry: Boolean(item.expiryDate),
  }));

  const { data: insertedProducts, error: prodErr } = await supabase
    .from("products")
    .insert(productPayloads)
    .select("id");

  if (prodErr || !insertedProducts || insertedProducts.length !== items.length) {
    return NextResponse.json(
      {
        error: prodErr?.message ?? "Failed to bulk insert imported products.",
        importedCount: 0,
      },
      { status: 500 }
    );
  }

  const variantPayloads = items.map((item, idx) => {
    const variantLabel =
      item.size || item.colour
        ? [item.size, item.colour].filter(Boolean).join(" / ")
        : "Standard";
    return {
      business_id: access.actor.businessId,
      product_id: insertedProducts[idx].id,
      variant_name: variantLabel,
      size: item.size || null,
      colour: item.colour || null,
      sku: item.sku || null,
      barcode: item.barcode || null,
      purchase_cost: item.purchaseCost,
      mrp: item.mrp,
      selling_price: item.sellingPrice,
    };
  });

  const { data: insertedVariants, error: varErr } = await supabase
    .from("product_variants")
    .insert(variantPayloads)
    .select("id");

  if (varErr || !insertedVariants || insertedVariants.length !== items.length) {
    return NextResponse.json(
      {
        error: varErr?.message ?? "Failed to insert imported variants.",
        importedCount: 0,
      },
      { status: 500 }
    );
  }

  const batchPayloads = items.map((item, idx) => {
    const isExpired = getExpiryBucket(item.expiryDate) === "expired";
    return {
      business_id: access.actor.businessId,
      branch_id: branchId,
      product_id: insertedProducts[idx].id,
      variant_id: insertedVariants[idx].id,
      batch_number: item.batchNumber || "BATCH-01",
      supplier_name: item.supplierName || null,
      expiry_date: item.expiryDate,
      purchase_cost: item.purchaseCost,
      mrp: item.mrp,
      selling_price: item.sellingPrice,
      qty_purchased: item.quantity,
      qty_available: item.quantity,
      is_blocked: isExpired,
    };
  });

  const { data: insertedBatches, error: batchErr } = await supabase
    .from("product_batches")
    .insert(batchPayloads)
    .select("id");

  if (batchErr || !insertedBatches || insertedBatches.length !== items.length) {
    return NextResponse.json(
      {
        error: batchErr?.message ?? "Failed to insert imported batches.",
        importedCount: 0,
      },
      { status: 500 }
    );
  }

  const movementPayloads = items
    .map((item, idx) =>
      item.quantity > 0
        ? {
            business_id: access.actor.businessId,
            branch_id: branchId,
            product_id: insertedProducts[idx].id,
            variant_id: insertedVariants[idx].id,
            batch_id: insertedBatches[idx].id,
            movement_type: "manual_add" as const,
            quantity_delta: item.quantity,
            unit_cost: item.purchaseCost,
            reason: "Bulk Excel/CSV import",
            actor_user_id: access.actor.userId,
          }
        : null
    )
    .filter((m): m is NonNullable<typeof m> => m !== null);

  if (movementPayloads.length > 0) {
    await supabase.from("inventory_movements").insert(movementPayloads);
  }

  return NextResponse.json(
    { ok: true, importedCount: insertedProducts.length },
    { status: 201 }
  );
}
