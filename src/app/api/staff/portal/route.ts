import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeIndianPhone } from "@/lib/auth/phone";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { isAuthorizedSuperAdminIdentity } from "@/lib/auth/super-admin";
import { getOwnerQuotaContext } from "@/lib/billing/owner-quota";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const staffPortalSchema = z.object({
  businessId: z
    .string()
    .trim()
    .min(2, "Enter the Business ID given by your Business Owner."),
  mobile: z
    .string()
    .trim()
    .transform((v) => normalizeIndianPhone(v))
    .refine((v): v is string => v !== null, {
      message: "Enter a valid 10-digit Indian mobile number.",
    }),
  password: z
    .string()
    .min(8, "Enter your account password (minimum 8 characters)."),
  roleTitle: z.string().trim().max(60).optional().default("Staff Member"),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = staffPortalSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid staff credentials." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const ctx = await getCurrentUserContext();
  const admin = createAdminClient();

  if (
    ctx &&
    isAuthorizedSuperAdminIdentity(ctx.email, ctx.phoneE164) &&
    (!ctx.phoneE164 || ctx.phoneE164 === d.mobile)
  ) {
    return NextResponse.json({
      ok: true,
      status: "active",
      redirectTo: "/employee",
      message: "Super Admin direct access granted to Staff Dashboard.",
    });
  }

  // Look up the exact staff user by mobile number so staff can sign in seamlessly
  // even if the owner or another account was previously logged in on this device.
  let { data: staffProfile } = await admin
    .from("user_profiles")
    .select("id, full_name, email, phone_e164, is_active")
    .eq("phone_e164", d.mobile)
    .maybeSingle();

  // Backfill phone_e164 if signed-in user lacked phone_e164 on user_profiles
  if (!staffProfile && ctx?.email && !ctx.phoneE164) {
    await admin
      .from("user_profiles")
      .update({ phone_e164: d.mobile })
      .eq("id", ctx.userId);
    staffProfile = {
      id: ctx.userId,
      full_name: ctx.fullName,
      email: ctx.email,
      phone_e164: d.mobile,
      is_active: true,
    };
  }

  if (!staffProfile?.email) {
    return NextResponse.json(
      {
        error:
          "No LocalLoop account is registered with that mobile number. Ask your Business Owner to add you in Staff & Permissions, or register an account first.",
      },
      { status: 404 }
    );
  }

  if (staffProfile.is_active === false) {
    return NextResponse.json(
      {
        error:
          "This account is suspended. Contact your Business Owner or Super Admin.",
      },
      { status: 403 }
    );
  }

  // Verify the entered password against the staff profile's email and switch session cleanly
  const supabase = await createClient();
  const { error: pwdErr } = await supabase.auth.signInWithPassword({
    email: staffProfile.email,
    password: d.password,
  });

  if (pwdErr) {
    return NextResponse.json(
      { error: "Invalid password for this mobile number. Please try again." },
      { status: 401 }
    );
  }

  // Resolve target business by UUID OR Business ID slug
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      d.businessId
    );

  const { data: targetBusiness } = await admin
    .from("businesses")
    .select("id, owner_id, name, slug, is_active")
    .eq(
      isUuid ? "id" : "slug",
      isUuid ? d.businessId : d.businessId.toLowerCase()
    )
    .maybeSingle();

  if (!targetBusiness) {
    return NextResponse.json(
      {
        error:
          "Invalid Business ID. Ask your Business Owner for their exact Business ID from Staff & Permissions.",
      },
      { status: 404 }
    );
  }

  const { data: existingEmp } = await admin
    .from("business_employees")
    .select("id, status, role_title, permissions")
    .eq("business_id", targetBusiness.id)
    .eq("user_id", staffProfile.id)
    .maybeSingle();

  if (existingEmp) {
    const perms =
      existingEmp.permissions && typeof existingEmp.permissions === "object"
        ? (existingEmp.permissions as Record<string, unknown>)
        : {};

    if (perms.__blocked === true) {
      return NextResponse.json(
        {
          ok: false,
          status: "blocked",
          error: `Access blocked: You have been blocked from ${targetBusiness.name} by the Business Owner.${typeof perms.__blockReason === "string" && perms.__blockReason ? ` Reason: ${perms.__blockReason}` : ""}`,
        },
        { status: 403 }
      );
    }

    if (existingEmp.status === "disabled") {
      return NextResponse.json(
        {
          ok: false,
          status: "disabled",
          error: `Temporarily disabled: Your staff access for ${targetBusiness.name} is paused by the Business Owner. Ask them to reactivate your access.`,
        },
        { status: 403 }
      );
    }

    if (existingEmp.status === "invited") {
      return NextResponse.json({
        ok: true,
        status: "pending",
        businessName: targetBusiness.name,
        message: `Waiting for approval from ${targetBusiness.name}'s Business Owner on their Staff Management dashboard.`,
      });
    }

    await admin
      .from("user_roles")
      .upsert(
        { user_id: staffProfile.id, role: "business_employee" },
        { onConflict: "user_id,role" }
      );

    return NextResponse.json({
      ok: true,
      status: "active",
      businessName: targetBusiness.name,
      redirectTo: "/employee",
      message: `Welcome back, ${staffProfile.full_name}! Opening ${targetBusiness.name} Staff Dashboard...`,
    });
  }

  // New staff request -> check owner's aggregate membership staff limit across all businesses
  const { quota } = await getOwnerQuotaContext(targetBusiness.owner_id, false);
  if (quota.totalStaffCount >= quota.maxStaff) {
    return NextResponse.json(
      {
        error: `${targetBusiness.name}'s owner has reached their ${quota.displayName} plan staff limit (${quota.totalStaffCount}/${quota.maxStaff} staff). Ask the business owner to upgrade their plan.`,
      },
      { status: 403 }
    );
  }

  const { error: insertErr } = await admin.from("business_employees").insert({
    business_id: targetBusiness.id,
    user_id: staffProfile.id,
    role_title: d.roleTitle || "Staff Member",
    status: "invited",
    permissions: {
      can_bill: true,
      can_scan_qr: true,
      can_register_customers: true,
      can_manage_appointments: false,
      can_manage_inventory: false,
      can_view_cost_price: false,
      can_view_reports: false,
    },
  });

  if (insertErr) {
    return NextResponse.json(
      { error: insertErr.message || "Failed to send staff approval request." },
      { status: 500 }
    );
  }

  await Promise.all([
    admin
      .from("user_roles")
      .upsert(
        { user_id: staffProfile.id, role: "business_employee" },
        { onConflict: "user_id,role" }
      ),
    admin.from("audit_logs").insert({
      actor_user_id: staffProfile.id,
      business_id: targetBusiness.id,
      action: "employee.join_requested",
      entity_type: "business_employee",
      metadata: { mobile: d.mobile, role_title: d.roleTitle },
    }),
  ]);

  return NextResponse.json({
    ok: true,
    status: "pending",
    businessName: targetBusiness.name,
    message: `Staff request sent to ${targetBusiness.name}! Wait for the Business Owner to approve you on their dashboard.`,
  });
}
