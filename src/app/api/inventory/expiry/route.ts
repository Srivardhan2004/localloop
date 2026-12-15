import { NextResponse } from "next/server";
import { getInventoryActorContext } from "@/lib/inventory/access";
import { getExpiryBucket } from "@/lib/inventory/metrics";
import { createClient } from "@/lib/supabase/server";
import { clearanceActionSchema } from "@/lib/validators/phase3";

export async function POST(request: Request) {
  const access = await getInventoryActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canManageInventory) {
    return NextResponse.json(
      { error: "You do not have permission to manage expiry actions." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = clearanceActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid clearance action." },
      { status: 400 }
    );
  }

  const { batchId, action, clearancePrice } = parsed.data;
  const supabase = await createClient();

  const { data: batch } = await supabase
    .from("product_batches")
    .select("id, expiry_date, selling_price, mrp, is_blocked")
    .eq("id", batchId)
    .eq("business_id", access.actor.businessId)
    .maybeSingle();

  if (!batch) {
    return NextResponse.json({ error: "Batch not found." }, { status: 404 });
  }

  const bucket = getExpiryBucket(batch.expiry_date);

  if (action === "approve_clearance") {
    // Hard safety guard: NEVER allow clearance or sale of expired batches
    if (bucket === "expired") {
      await supabase
        .from("product_batches")
        .update({
          is_blocked: true,
          clearance_approved: false,
          clearance_price: null,
        })
        .eq("id", batch.id)
        .eq("business_id", access.actor.businessId);

      return NextResponse.json(
        {
          error:
            "Expired products cannot be discounted or sold. This batch has been blocked.",
        },
        { status: 400 }
      );
    }

    if (!clearancePrice || clearancePrice <= 0) {
      return NextResponse.json(
        { error: "Provide a valid positive clearance price." },
        { status: 400 }
      );
    }

    const { error } = await supabase
      .from("product_batches")
      .update({
        clearance_price: clearancePrice,
        clearance_approved: true,
      })
      .eq("id", batch.id)
      .eq("business_id", access.actor.businessId);

    if (error) {
      return NextResponse.json(
        { error: error.message || "Failed to approve clearance price." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  }

  if (action === "clear_clearance") {
    const { error } = await supabase
      .from("product_batches")
      .update({
        clearance_price: null,
        clearance_approved: false,
      })
      .eq("id", batch.id)
      .eq("business_id", access.actor.businessId);

    if (error) {
      return NextResponse.json(
        { error: error.message || "Failed to clear clearance discount." },
        { status: 500 }
      );
    }
    return NextResponse.json({ ok: true });
  }

  // block_expired
  const { error } = await supabase
    .from("product_batches")
    .update({
      is_blocked: true,
      clearance_approved: false,
      clearance_price: null,
    })
    .eq("id", batch.id)
    .eq("business_id", access.actor.businessId);

  if (error) {
    return NextResponse.json(
      { error: error.message || "Failed to block batch." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
