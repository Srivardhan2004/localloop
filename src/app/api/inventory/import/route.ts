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
  let importedCount = 0;

  for (const item of items) {
    let categoryId: string | null = null;
    if (item.category) {
      const catSlug = slugifyBusinessName(item.category);
      if (categoryCache.has(catSlug)) {
        categoryId = categoryCache.get(catSlug)!;
      } else {
        const { data: catRow } = await supabase
          .from("product_categories")
          .upsert(
            {
              business_id: access.actor.businessId,
              name: item.category,
              slug: catSlug,
            },
            { onConflict: "business_id,slug" }
          )
          .select("id")
          .single();
        if (catRow) {
          categoryId = catRow.id;
          categoryCache.set(catSlug, catRow.id);
        }
      }
    }

    const { data: product, error: prodErr } = await supabase
      .from("products")
      .insert({
        business_id: access.actor.businessId,
        category_id: categoryId,
        name: item.name,
        sku: item.sku || null,
        barcode: item.barcode || null,
        brand: item.brand || null,
        unit: item.unit || "pcs",
        has_variants: Boolean(item.size || item.colour),
        track_expiry: Boolean(item.expiryDate),
      })
      .select("id")
      .single();

    if (prodErr || !product) {
      return NextResponse.json(
        {
          error: `Import stopped after ${importedCount} items on "${item.name}": ${prodErr?.message ?? "insert error"}`,
          importedCount,
        },
        { status: 500 }
      );
    }

    const variantLabel =
      item.size || item.colour
        ? [item.size, item.colour].filter(Boolean).join(" / ")
        : "Standard";

    const { data: variant, error: varErr } = await supabase
      .from("product_variants")
      .insert({
        business_id: access.actor.businessId,
        product_id: product.id,
        variant_name: variantLabel,
        size: item.size || null,
        colour: item.colour || null,
        sku: item.sku || null,
        barcode: item.barcode || null,
        purchase_cost: item.purchaseCost,
        mrp: item.mrp,
        selling_price: item.sellingPrice,
      })
      .select("id")
      .single();

    if (varErr || !variant) {
      return NextResponse.json(
        { error: varErr?.message ?? "Failed to insert imported variant.", importedCount },
        { status: 500 }
      );
    }

    const isExpired = getExpiryBucket(item.expiryDate) === "expired";

    const { data: batch, error: batchErr } = await supabase
      .from("product_batches")
      .insert({
        business_id: access.actor.businessId,
        branch_id: branchId,
        product_id: product.id,
        variant_id: variant.id,
        batch_number: item.batchNumber || "BATCH-01",
        supplier_name: item.supplierName || null,
        expiry_date: item.expiryDate,
        purchase_cost: item.purchaseCost,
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
        { error: batchErr?.message ?? "Failed to insert imported batch.", importedCount },
        { status: 500 }
      );
    }

    if (item.quantity > 0) {
      await supabase.from("inventory_movements").insert({
        business_id: access.actor.businessId,
        branch_id: branchId,
        product_id: product.id,
        variant_id: variant.id,
        batch_id: batch.id,
        movement_type: "manual_add",
        quantity_delta: item.quantity,
        unit_cost: item.purchaseCost,
        reason: "Bulk Excel/CSV import",
        actor_user_id: access.actor.userId,
      });
    }

    importedCount += 1;
  }

  return NextResponse.json({ ok: true, importedCount }, { status: 201 });
}
