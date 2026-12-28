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
  const admin = createAdminClient();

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

  const { data: existingEmp } = await admin
    .from("business_employees")
    .select("id, user_id, status, permissions")
    .eq("id", employeeId)
    .eq("business_id", business.id)
    .maybeSingle();

  if (!existingEmp) {
    return NextResponse.json(
      { error: "Employee record not found." },
      { status: 404 }
    );
  }

  const patch: Record<string, unknown> = {};
  if (data.roleTitle !== undefined) patch.role_title = data.roleTitle;
  if (data.branchId !== undefined) patch.branch_id = data.branchId;
  if (data.status !== undefined) patch.status = data.status;

  const currentPerms =
    existingEmp.permissions && typeof existingEmp.permissions === "object"
      ? (existingEmp.permissions as Record<string, unknown>)
      : {};

  if (data.permissions !== undefined) {
    patch.permissions = {
      ...data.permissions,
      ...(currentPerms.__blocked ? { __blocked: true } : {}),
      ...(currentPerms.__blockReason
        ? { __blockReason: currentPerms.__blockReason }
        : {}),
    };
  }

  if (data.accessAction === "activate" || data.accessAction === "unblock") {
    patch.status = "active";
    const cleaned = {
      ...(data.permissions ?? currentPerms),
    } as Record<string, unknown>;
    delete cleaned.__blocked;
    delete cleaned.__blockReason;
    patch.permissions = cleaned;
  } else if (data.accessAction === "temp_disable") {
    patch.status = "disabled";
    const cleaned = {
      ...(data.permissions ?? currentPerms),
    } as Record<string, unknown>;
    delete cleaned.__blocked;
    delete cleaned.__blockReason;
    patch.permissions = cleaned;
  } else if (data.accessAction === "block") {
    patch.status = "disabled";
    patch.permissions = {
      ...(data.permissions ?? currentPerms),
      __blocked: true,
      ...(data.blockReason?.trim()
        ? { __blockReason: data.blockReason.trim() }
        : {}),
    };
  }

  const targetStatus = (patch.status as string | undefined) ?? existingEmp.status;
  const isSuperAdmin = isAuthorizedSuperAdminIdentity(ctx.email, ctx.phoneE164);
  if (
    !isSuperAdmin &&
    existingEmp.status === "disabled" &&
    (targetStatus === "active" || targetStatus === "invited")
  ) {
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

  const { data: updated, error } = await admin
    .from("business_employees")
    .update(patch)
    .eq("id", employeeId)
    .eq("business_id", business.id)
    .select(
      "id, role_title, branch_id, status, permissions, business_branches(name)"
    )
    .maybeSingle();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "Employee record not found." },
      { status: error ? 500 : 404 }
    );
  }

  if (updated.status === "active") {
    await admin
      .from("user_roles")
      .upsert(
        { user_id: existingEmp.user_id, role: "business_employee" },
        { onConflict: "user_id,role" }
      );
  }

  try {
    await admin.from("audit_logs").insert({
      actor_user_id: ctx.userId,
      business_id: business.id,
      action: data.accessAction ? `employee.${data.accessAction}` : "employee.updated",
      entity_type: "business_employee",
      entity_id: updated.id,
      metadata: patch,
    });
  } catch {
    // Non-blocking audit fallback
  }

  const branchObj = Array.isArray(updated.business_branches)
    ? updated.business_branches[0]
    : updated.business_branches;

  return NextResponse.json({
    employee: {
      id: updated.id,
      role_title: updated.role_title,
      branch_id: updated.branch_id,
      branch_name: branchObj?.name ?? "All / Main",
      status: updated.status,
      permissions: updated.permissions,
    },
  });
}

export async function DELETE(
  _request: Request,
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
  const admin = createAdminClient();

  const { data: existingEmp } = await admin
    .from("business_employees")
    .select("id, user_id, role_title")
    .eq("id", employeeId)
    .eq("business_id", business.id)
    .maybeSingle();

  if (!existingEmp) {
    return NextResponse.json(
      { error: "Staff member not found." },
      { status: 404 }
    );
  }

  const { error: delErr } = await admin
    .from("business_employees")
    .delete()
    .eq("id", employeeId)
    .eq("business_id", business.id);

  if (delErr) {
    return NextResponse.json(
      { error: delErr.message || "Could not delete staff member." },
      { status: 500 }
    );
  }

  // If this user has no other business_employees assignments, clean up business_employee role
  const { count: remainingAssignments } = await admin
    .from("business_employees")
    .select("id", { count: "exact", head: true })
    .eq("user_id", existingEmp.user_id);

  if ((remainingAssignments ?? 0) === 0) {
    await admin
      .from("user_roles")
      .delete()
      .eq("user_id", existingEmp.user_id)
      .eq("role", "business_employee");
  }

  try {
    await admin.from("audit_logs").insert({
      actor_user_id: ctx.userId,
      business_id: business.id,
      action: "employee.deleted",
      entity_type: "business_employee",
      entity_id: employeeId,
      metadata: {
        user_id: existingEmp.user_id,
        role_title: existingEmp.role_title,
      },
    });
  } catch {
    // Non-blocking audit fallback
  }

  return NextResponse.json({ ok: true, deletedId: employeeId });
}
