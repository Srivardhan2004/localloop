import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { createSupplierSchema } from "@/lib/validators/phase4";

export async function GET() {
  const ctx = await getCurrentUserContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasRequiredRole(ctx.roles, "business_owner")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const business = ctx.ownedBusinesses[0];
  if (!business) {
    return NextResponse.json({ error: "Business not found." }, { status: 404 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("suppliers")
    .select(
      "id, name, contact_person, phone_e164, email, gstin, address, notes, outstanding_balance, created_at"
    )
    .eq("business_id", business.id)
    .eq("is_active", true)
    .order("name", { ascending: true });

  if (error) {
    return NextResponse.json(
      { error: error.message || "Failed to load suppliers." },
      { status: 500 }
    );
  }

  return NextResponse.json({ suppliers: data ?? [] });
}

export async function POST(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasRequiredRole(ctx.roles, "business_owner")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const business = ctx.ownedBusinesses[0];
  if (!business) {
    return NextResponse.json({ error: "Business not found." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createSupplierSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid supplier data." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const supabase = await createClient();

  const { data: supplier, error } = await supabase
    .from("suppliers")
    .insert({
      business_id: business.id,
      name: d.name,
      contact_person: d.contactPerson || null,
      phone_e164: d.phone || null,
      email: d.email || null,
      gstin: d.gstin || null,
      address: d.address || null,
      notes: d.notes || null,
    })
    .select(
      "id, name, contact_person, phone_e164, email, gstin, address, notes, outstanding_balance, created_at"
    )
    .single();

  if (error || !supplier) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create supplier." },
      { status: 500 }
    );
  }

  return NextResponse.json({ supplier }, { status: 201 });
}
