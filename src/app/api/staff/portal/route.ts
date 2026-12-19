import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeIndianPhone } from "@/lib/auth/phone";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { isAuthorizedSuperAdminIdentity } from "@/lib/auth/super-admin";
import { getSubscriptionPlanLimits } from "@/lib/billing/subscriptions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const staffPortalSchema = z.object({
  businessId: z.string().trim().min(2, "Enter the Business ID given by your Business Owner."),
  mobile: z
    .string()
    .trim()
    .transform((v) => normalizeIndianPhone(v))
    .refine((v): v is string => v !== null, {
      message: "Enter a valid 10-digit Indian mobile number.",
    }),
  password: z.string().min(8, "Enter your account password (minimum 8 characters)."),
  roleTitle: z.string().trim().max(60).optional().default("Staff Member"),
});

export async function POST(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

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
  const isSuperAdmin = isAuthorizedSuperAdminIdentity(ctx.email, ctx.phoneE164);

  if (isSuperAdmin) {
    return NextResponse.json({
      ok: true,
      status: "active",
      redirectTo: "/employee",
      message: "Super Admin direct access granted to Staff Dashboard.",
    });
  }

  // Verify user's registered mobile number matches
  if (ctx.phoneE164 && ctx.phoneE164 !== d.mobile) {
    return NextResponse.json(
      {
        error:
          "Mobile number does not match your signed-in LocalLoop account.",
      },
      { status: 403 }
    );
  }

  // Re-verify password before opening or requesting staff portal
  if (!ctx.email) {
    return NextResponse.json(
      { error: "Account email missing for password check." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { error: pwdErr } = await supabase.auth.signInWithPassword({
    email: ctx.email,
    password: d.password,
  });

  if (pwdErr) {
    return NextResponse.json(
      { error: "Invalid password. Please verify your password and try again." },
      { status: 401 }
    );
  }

  // Resolve target business by UUID OR Business ID slug
  const admin = createAdminClient();
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      d.businessId
    );

  const { data: targetBusiness } = await admin
    .from("businesses")
    .select("id, name, slug, is_active")
    .eq(isUuid ? "id" : "slug", isUuid ? d.businessId : d.businessId.toLowerCase())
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
    .select("id, status, role_title")
    .eq("business_id", targetBusiness.id)
    .eq("user_id", ctx.userId)
    .maybeSingle();

  if (existingEmp) {
    if (existingEmp.status === "disabled") {
      return NextResponse.json(
        {
          ok: false,
          status: "disabled",
          error: `Error: You are no longer a member of business staff for ${targetBusiness.name}. Ask the business owner if access was disabled.`,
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
        { user_id: ctx.userId, role: "business_employee" },
        { onConflict: "user_id,role" }
      );

    return NextResponse.json({
      ok: true,
      status: "active",
      businessName: targetBusiness.name,
      redirectTo: "/employee",
      message: `Welcome back to ${targetBusiness.name}! Opening Staff Dashboard...`,
    });
  }

  // New staff request -> check owner's membership staff limit first
  const [{ data: subRows }, { count: currentStaffCount }] = await Promise.all([
    admin
      .from("subscriptions")
      .select("plan_code, status, ends_at")
      .eq("business_id", targetBusiness.id)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(1),
    admin
      .from("business_employees")
      .select("id", { count: "exact", head: true })
      .eq("business_id", targetBusiness.id)
      .in("status", ["active", "invited"]),
  ]);

  const activeSub = subRows?.[0];
  const limits = getSubscriptionPlanLimits(activeSub?.plan_code);
  if ((currentStaffCount ?? 0) >= limits.maxStaff) {
    return NextResponse.json(
      {
        error: `${targetBusiness.name} has reached its ${limits.displayName} plan staff limit (${limits.maxStaff} staff). Ask the business owner to upgrade their plan.`,
      },
      { status: 403 }
    );
  }

  const { error: insertErr } = await admin.from("business_employees").insert({
    business_id: targetBusiness.id,
    user_id: ctx.userId,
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
        { user_id: ctx.userId, role: "business_employee" },
        { onConflict: "user_id,role" }
      ),
    admin.from("audit_logs").insert({
      actor_user_id: ctx.userId,
      business_id: targetBusiness.id,
      action: "employee.join_requested",
      entity_type: "business_employee",
      entity_id: ctx.userId,
      metadata: { role_title: d.roleTitle || "Staff Member" },
    }),
  ]);

  return NextResponse.json(
    {
      ok: true,
      status: "pending",
      businessName: targetBusiness.name,
      message: `Request sent! Waiting for approval from ${targetBusiness.name}'s Business Owner on their dashboard.`,
    },
    { status: 202 }
  );
}
