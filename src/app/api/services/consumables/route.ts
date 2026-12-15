import { NextResponse } from "next/server";
import { getServiceActorContext } from "@/lib/services/access";
import { createClient } from "@/lib/supabase/server";
import { createConsumableSchema } from "@/lib/validators/phase8";

export async function POST(request: Request) {
  const access = await getServiceActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.isOwner) {
    return NextResponse.json(
      { error: "Only the business owner can log consumable purchases." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createConsumableSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid consumable entry." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const supabase = await createClient();

  const { data: consumable, error } = await supabase
    .from("service_consumables")
    .insert({
      business_id: access.actor.businessId,
      item_name: d.itemName,
      unit: d.unit,
      quantity: d.quantity,
      purchase_cost: d.purchaseCost,
      notes: d.notes || null,
    })
    .select("*")
    .single();

  if (error || !consumable) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to record consumable." },
      { status: 500 }
    );
  }

  return NextResponse.json({ consumable }, { status: 201 });
}
