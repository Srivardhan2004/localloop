import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { isAuthorizedSuperAdminIdentity } from "@/lib/auth/super-admin";
import { getOwnerQuotaContext } from "@/lib/billing/owner-quota";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseServiceRoleEnv } from "@/lib/supabase/env";
import { inviteEmployeeSchema } from "@/lib/validators/phase2";

export async function GET() {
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

  const isSuperAdmin = isAuthorizedSuperAdminIdentity(ctx.email, ctx.phoneE164);
  const { quota } = await getOwnerQuotaContext(ctx.userId, isSuperAdmin);

  const admin = createAdminClient();
  const { data: rows, error } = await admin
    .from("business_employees")
    .select(
      "id, business_id, branch_id, user_id, role_title, permissions, status, created_at, user_profiles!business_employees_user_id_fkey(full_name, email, phone_e164), business_branches(name)"
    )
    .eq("business_id", business.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: error.message || "Failed to load employees." },
      { status: 500 }
    );
  }

  const employees = (rows ?? []).map((row) => {
    const profile = Array.isArray(row.user_profiles)
      ? row.user_profiles[0]
      : row.user_profiles;
    const branch = Array.isArray(row.business_branches)
      ? row.business_branches[0]
      : row.business_branches;

    return {
      id: row.id,
      user_id: row.user_id,
      branch_id: row.branch_id,
      branch_name: branch?.name ?? "All / Main",
      role_title: row.role_title,
      status: row.status,
      permissions: row.permissions,
      full_name: profile?.full_name ?? "Staff Member",
      email: profile?.email ?? null,
      phone_e164: profile?.phone_e164 ?? null,
      created_at: row.created_at,
    };
  });

  return NextResponse.json({ employees, quota });
}

export async function POST(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "business_owner")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const svc = getSupabaseServiceRoleEnv();
  if (!svc.isConfigured) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY is required to add employees." },
      { status: 503 }
    );
  }

  const business = ctx.ownedBusinesses[0];
  if (!business) {
    return NextResponse.json({ error: "Business not found." }, { status: 404 });
  }

  // Enforce aggregate owner plan staff limits (Basic = 3, Medium = 10, Premium = 20-30) unless Super Admin
  const isSuperAdmin = isAuthorizedSuperAdminIdentity(ctx.email, ctx.phoneE164);
  if (!isSuperAdmin) {
    const { quota } = await getOwnerQuotaContext(ctx.userId, false);
    if (quota.totalStaffCount >= quota.maxStaff) {
      return NextResponse.json(
        {
          error: `Staff limit reached for your ${quota.displayName} plan (${quota.totalStaffCount}/${quota.maxStaff} staff across ${quota.businessCount} business(es)). Upgrade your membership in /vendor/billing to add more staff.`,
        },
        { status: 403 }
      );
    }
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = inviteEmployeeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid employee payload." },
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

  const [{ data: existingByEmail }, { data: existingByPhone }] =
    await Promise.all([
      admin
        .from("user_profiles")
        .select("id, full_name, email, phone_e164")
        .ilike("email", data.email)
        .maybeSingle(),
      admin
        .from("user_profiles")
        .select("id, full_name, email, phone_e164")
        .eq("phone_e164", data.phone)
        .maybeSingle(),
    ]);

  if (
    existingByEmail &&
    existingByPhone &&
    existingByEmail.id !== existingByPhone.id
  ) {
    return NextResponse.json(
      {
        error:
          "This email and mobile belong to two separate existing LocalLoop accounts. Match the exact email & mobile for that person.",
      },
      { status: 409 }
    );
  }

  let targetUserId: string | null =
    existingByEmail?.id ?? existingByPhone?.id ?? null;
  let createdNewAuthUser = false;

  if (!targetUserId) {
    const { data: authCreated, error: authErr } =
      await admin.auth.admin.createUser({
        email: data.email,
        password: data.password,
        email_confirm: true,
        phone: data.phone,
        phone_confirm: true,
        user_metadata: {
          full_name: data.fullName,
          phone_e164: data.phone,
        },
      });

    if (authErr || !authCreated.user) {
      return NextResponse.json(
        { error: authErr?.message ?? "Failed to create employee account." },
        { status: 400 }
      );
    }

    targetUserId = authCreated.user.id;
    createdNewAuthUser = true;
  }

  try {
    const { data: existingAssignment } = await admin
      .from("business_employees")
      .select("id, status, permissions")
      .eq("business_id", business.id)
      .eq("user_id", targetUserId)
      .maybeSingle();

    if (existingAssignment) {
      if (existingAssignment.status === "active") {
        return NextResponse.json(
          { error: "This staff member is already active in your business." },
          { status: 409 }
        );
      }

      // Re-allocate / reactivate an existing disabled/invited staff record smoothly
      const cleanPerms = { ...data.permissions };
      const { error: reactivateErr } = await admin
        .from("business_employees")
        .update({
          branch_id: data.branchId ?? null,
          role_title: data.roleTitle,
          permissions: cleanPerms,
          status: "active",
        })
        .eq("id", existingAssignment.id);

      if (reactivateErr) throw reactivateErr;

      await admin
        .from("user_roles")
        .upsert(
          { user_id: targetUserId, role: "business_employee" },
          { onConflict: "user_id,role" }
        );

      return NextResponse.json(
        {
          ok: true,
          employeeId: existingAssignment.id,
          reallocated: true,
        },
        { status: 200 }
      );
    }

    if (createdNewAuthUser) {
      const { error: profErr } = await admin.from("user_profiles").upsert({
        id: targetUserId,
        full_name: data.fullName,
        email: data.email,
        phone_e164: data.phone,
      });
      if (profErr) throw profErr;
    } else if (!existingByPhone?.phone_e164) {
      // Backfill phone_e164 if the existing user profile lacked it
      await admin
        .from("user_profiles")
        .update({ phone_e164: data.phone })
        .eq("id", targetUserId);
    }

    const { error: roleErr } = await admin
      .from("user_roles")
      .upsert(
        { user_id: targetUserId, role: "business_employee" },
        { onConflict: "user_id,role" }
      );
    if (roleErr) throw roleErr;

    const { data: employeeRow, error: empErr } = await admin
      .from("business_employees")
      .insert({
        business_id: business.id,
        branch_id: data.branchId ?? null,
        user_id: targetUserId,
        role_title: data.roleTitle,
        permissions: data.permissions,
        status: "active",
        invited_by: ctx.userId,
      })
      .select("id")
      .single();

    if (empErr || !employeeRow) throw empErr;

    await admin.from("audit_logs").insert({
      actor_user_id: ctx.userId,
      business_id: business.id,
      action: "employee.added",
      entity_type: "business_employee",
      entity_id: employeeRow.id,
      metadata: {
        role_title: data.roleTitle,
        permissions: data.permissions,
      },
    });

    return NextResponse.json({ ok: true, employeeId: employeeRow.id }, { status: 201 });
  } catch (err) {
    if (createdNewAuthUser && targetUserId) {
      await admin.auth.admin.deleteUser(targetUserId);
    }
    const message =
      err instanceof Error ? err.message : "Failed to add employee.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
