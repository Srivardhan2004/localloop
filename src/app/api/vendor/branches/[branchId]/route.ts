import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { updateBranchSchema } from "@/lib/validators/phase2";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ branchId: string }> }
) {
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

  const { branchId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = updateBranchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid branch update." },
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

  const patch: Record<string, unknown> = {};
  if (data.name !== undefined) patch.name = data.name;
  if (data.address !== undefined) patch.address = data.address || null;
  if (data.phone !== undefined) patch.phone_e164 = data.phone || null;
  if (data.isPrimary !== undefined) patch.is_primary = data.isPrimary;
  if (data.isActive !== undefined) patch.is_active = data.isActive;

  const { data: updated, error } = await supabase
    .from("business_branches")
    .update(patch)
    .eq("id", branchId)
    .eq("business_id", business.id)
    .select("id, name, address, phone_e164, is_primary, is_active, created_at")
    .maybeSingle();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "Branch not found." },
      { status: error ? 500 : 404 }
    );
  }

  return NextResponse.json({ branch: updated });
}
