import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { isAuthorizedSuperAdminIdentity } from "@/lib/auth/super-admin";
import { getOwnerQuotaContext } from "@/lib/billing/owner-quota";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { updateEmployeeSchema } from "@/lib/validators/phase2";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ employeeId: string }> }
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

  const { employeeId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = updateEmployeeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid employee update." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const supabase = await createClient();

  if (data.branchId) {
    const { data: branchRow } = await supabase
      .from("business_branches")
      .select("id")
      .eq("id", data.branchId)
      .eq("business_id", business.id)
      .maybeSingle();

    if (!branchRow) {
      return NextResponse.json(
        { error: "Selected branch does not belong to your business." },
        { status: 400 }
      );
    }
  }

  const patch: Record<string, unknown> = {};
  if (data.roleTitle !== undefined) patch.role_title = data.roleTitle;
  if (data.branchId !== undefined) patch.branch_id = data.branchId;
  if (data.status !== undefined) patch.status = data.status;
  if (data.permissions !== undefined) patch.permissions = data.permissions;

  const isSuperAdmin = isAuthorizedSuperAdminIdentity(ctx.email, ctx.phoneE164);
  if (!isSuperAdmin && (data.status === "active" || data.status === "invited")) {
    const { data: existingEmp } = await supabase
      .from("business_employees")
      .select("status")
      .eq("id", employeeId)
      .eq("business_id", business.id)
      .maybeSingle();

    if (existingEmp?.status === "disabled") {
      const { quota } = await getOwnerQuotaContext(ctx.userId, false);
      if (quota.totalStaffCount >= quota.maxStaff) {
        return NextResponse.json(
          {
            error: `Staff limit reached for your ${quota.displayName} plan (${quota.totalStaffCount}/${quota.maxStaff} staff). Upgrade your plan in /vendor/billing to re-enable this staff member.`,
          },
          { status: 403 }
        );
      }
    }
  }

  const { data: updated, error } = await supabase
    .from("business_employees")
    .update(patch)
    .eq("id", employeeId)
    .eq("business_id", business.id)
    .select("id, role_title, branch_id, status, permissions")
    .maybeSingle();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "Employee record not found." },
      { status: error ? 500 : 404 }
    );
  }

  try {
    const admin = createAdminClient();
    await admin.from("audit_logs").insert({
      actor_user_id: ctx.userId,
      business_id: business.id,
      action: "employee.updated",
      entity_type: "business_employee",
      entity_id: updated.id,
      metadata: patch,
    });
  } catch {
    // Non-blocking audit fallback
  }

  return NextResponse.json({ employee: updated });
}
