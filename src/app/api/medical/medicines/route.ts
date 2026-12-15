import { NextResponse } from "next/server";
import { getInventoryActorContext } from "@/lib/inventory/access";
import { getExpiryBucket, getTodayIsoDate } from "@/lib/inventory/metrics";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  createMedicineSchema,
  toggleMedicineRecallSchema,
} from "@/lib/validators/phase11";

export async function GET() {
  const access = await getInventoryActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const admin = createAdminClient();
  const [medRes, batchesRes] = await Promise.all([
    admin
      .from("medicine_metadata")
      .select("*, products(id, name, sku, low_stock_threshold)")
      .eq("business_id", access.actor.businessId)
      .order("created_at", { ascending: false }),
    admin
      .from("product_batches")
      .select(
        "id, product_id, batch_number, expiry_date, purchase_cost, mrp, selling_price, qty_available, is_blocked"
      )
      .eq("business_id", access.actor.businessId),
  ]);

  if (medRes.error) {
    return NextResponse.json(
      {
        error:
          "Phase 11 Medical Store tables are not ready yet. Run 0011_phase11_gym_medical.sql in Supabase SQL Editor.",
        migrationMissing: true,
      },
      { status: 503 }
    );
  }

  const todayIso = getTodayIsoDate();
  const batchesByProduct = new Map<
    string,
    Array<{
      id: string;
      batch_number: string | null;
      expiry_date: string | null;
      purchase_cost: number | null;
      mrp: number;
      selling_price: number;
      qty_available: number;
      is_blocked: boolean;
      expiry_bucket: string;
    }>
  >();

  let expiringOrExpiredCount = 0;

  for (const b of batchesRes.data ?? []) {
    const bucket = getExpiryBucket(b.expiry_date, todayIso);
    if (
      (bucket === "expired" ||
        bucket === "expiring_3d" ||
        bucket === "expiring_7d" ||
        bucket === "expiring_15d" ||
        bucket === "expiring_30d") &&
      (Number(b.qty_available) || 0) > 0
    ) {
      expiringOrExpiredCount += 1;
    }

    const arr = batchesByProduct.get(b.product_id) ?? [];
    arr.push({
      id: b.id,
      batch_number: b.batch_number,
      expiry_date: b.expiry_date,
      purchase_cost: access.actor.canViewCostPrice
        ? Number(b.purchase_cost) || 0
        : null,
      mrp: Number(b.mrp) || 0,
      selling_price: Number(b.selling_price) || 0,
      qty_available: Number(b.qty_available) || 0,
      is_blocked: b.is_blocked,
      expiry_bucket: bucket,
    });
    batchesByProduct.set(b.product_id, arr);
  }

  const medicines = (medRes.data ?? []).map((m) => {
    const prod = Array.isArray(m.products) ? m.products[0] : m.products;
    const batches = batchesByProduct.get(m.product_id) ?? [];
    const totalQty = batches.reduce((s, b) => s + b.qty_available, 0);
    return {
      ...m,
      medicine_name: prod?.name ?? "Medicine",
      total_qty: Math.round(totalQty * 100) / 100,
      batches,
    };
  });

  return NextResponse.json({
    medicines,
    summary: {
      totalMedicines: medicines.length,
      recalledCount: medicines.filter((m) => m.is_recalled).length,
      restrictedCount: medicines.filter((m) => m.sale_restricted).length,
      rxRequiredCount: medicines.filter((m) => m.prescription_required).length,
      expiringOrExpiredCount,
    },
  });
}

export async function POST(request: Request) {
  const access = await getInventoryActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canManageInventory) {
    return NextResponse.json(
      { error: "You do not have inventory management permission." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createMedicineSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid medicine details." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const admin = createAdminClient();

  const { data: product, error: prodErr } = await admin
    .from("products")
    .insert({
      business_id: access.actor.businessId,
      name: d.name,
      brand: d.manufacturer,
      unit: "strip",
      track_expiry: true,
      has_variants: false,
      low_stock_threshold: 10,
    })
    .select("id")
    .single();

  if (prodErr || !product) {
    return NextResponse.json(
      { error: prodErr?.message ?? "Failed to create medicine product." },
      { status: 500 }
    );
  }

  const { data: variant, error: varErr } = await admin
    .from("product_variants")
    .insert({
      business_id: access.actor.businessId,
      product_id: product.id,
      variant_name: "Standard",
    })
    .select("id")
    .single();

  if (varErr || !variant) {
    return NextResponse.json(
      { error: varErr?.message ?? "Failed to create medicine variant." },
      { status: 500 }
    );
  }

  const { error: batchErr } = await admin.from("product_batches").insert({
    business_id: access.actor.businessId,
    product_id: product.id,
    variant_id: variant.id,
    batch_number: d.batchNumber,
    expiry_date: d.expiryDate,
    purchase_cost: d.purchaseCost,
    mrp: d.mrp,
    selling_price: d.sellingPrice,
    qty_purchased: d.qty,
    qty_available: d.qty,
    is_blocked: d.saleRestricted,
  });

  if (batchErr) {
    return NextResponse.json(
      { error: batchErr.message || "Failed to save medicine batch." },
      { status: 500 }
    );
  }

  const rxRequired =
    d.prescriptionRequired ||
    d.scheduleClass === "Schedule H" ||
    d.scheduleClass === "Schedule H1" ||
    d.scheduleClass === "Schedule X";

  const { data: med, error: medErr } = await admin
    .from("medicine_metadata")
    .insert({
      business_id: access.actor.businessId,
      product_id: product.id,
      manufacturer: d.manufacturer,
      composition_generic: d.compositionGeneric ?? null,
      schedule_class: d.scheduleClass,
      prescription_required: rxRequired,
      sale_restricted: d.saleRestricted || d.scheduleClass === "Restricted",
      storage_instructions: d.storageInstructions ?? null,
    })
    .select("*")
    .single();

  if (medErr || !med) {
    return NextResponse.json(
      { error: medErr?.message ?? "Failed to save pharmacy compliance metadata." },
      { status: 500 }
    );
  }

  return NextResponse.json({ medicine: med }, { status: 201 });
}

export async function PATCH(request: Request) {
  const access = await getInventoryActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canManageInventory) {
    return NextResponse.json(
      { error: "You do not have permission to update recall status." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = toggleMedicineRecallSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid recall payload." },
      { status: 400 }
    );
  }

  const { medicineId, isRecalled, recallReason } = parsed.data;
  const admin = createAdminClient();

  const { data: med, error: medErr } = await admin
    .from("medicine_metadata")
    .update({
      is_recalled: isRecalled,
      recall_reason: isRecalled ? recallReason || "Recalled by pharmacy" : null,
    })
    .eq("id", medicineId)
    .eq("business_id", access.actor.businessId)
    .select("id, product_id, is_recalled, sale_restricted")
    .maybeSingle();

  if (medErr || !med) {
    return NextResponse.json(
      { error: medErr?.message ?? "Medicine not found." },
      { status: medErr ? 500 : 404 }
    );
  }

  await admin
    .from("product_batches")
    .update({ is_blocked: isRecalled || med.sale_restricted })
    .eq("product_id", med.product_id)
    .eq("business_id", access.actor.businessId);

  return NextResponse.json({ ok: true, medicine: med });
}
