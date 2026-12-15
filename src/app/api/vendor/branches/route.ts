import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { createBranchSchema } from "@/lib/validators/phase2";

export async function POST(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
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

  const parsed = createBranchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid branch details." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const supabase = await createClient();

  if (data.isPrimary) {
    await supabase
      .from("business_branches")
      .update({ is_primary: false })
      .eq("business_id", business.id);
  }

  const { data: branch, error } = await supabase
    .from("business_branches")
    .insert({
      business_id: business.id,
      name: data.name,
      address: data.address || null,
      phone_e164: data.phone || null,
      is_primary: data.isPrimary,
    })
    .select("id, name, address, phone_e164, is_primary, is_active, created_at")
    .single();

  if (error || !branch) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create branch." },
      { status: 500 }
    );
  }

  const { count } = await supabase
    .from("business_branches")
    .select("id", { count: "exact" })
    .eq("business_id", business.id)
    .eq("is_active", true);

  if (typeof count === "number" && count >= 1) {
    await supabase
      .from("businesses")
      .update({ branch_count: count })
      .eq("id", business.id)
      .eq("owner_id", ctx.userId);
  }

  return NextResponse.json({ branch }, { status: 201 });
}
