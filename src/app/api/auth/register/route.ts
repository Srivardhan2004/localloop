import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseServiceRoleEnv } from "@/lib/supabase/env";
import { slugifyBusinessName } from "@/lib/auth/phone";
import { isAuthorizedSuperAdminIdentity } from "@/lib/auth/super-admin";
import {
  getMsg91Status,
  verifyMsg91EmailOtp,
  verifyMsg91SmsOtp,
} from "@/lib/messaging/msg91";
import {
  verifyEmailOnlyOtp,
  verifyPhoneSimOtp,
} from "@/lib/messaging/phone-sim-otp";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { registerSchema } from "@/lib/validators/auth";

export async function POST(request: Request) {
  const rl = checkRateLimit(
    `register:${getClientIp(request)}`,
    10,
    15 * 60 * 1000
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many registration requests. Retry in ${rl.retryAfterSeconds}s.` },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSeconds) },
      }
    );
  }

  const env = getSupabaseServiceRoleEnv();
  if (!env.isConfigured) {
    return NextResponse.json(
      {
        error:
          "Server Supabase configuration is incomplete. Ensure NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY are set in .env.local.",
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid registration input.",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const admin = createAdminClient();

  // Prevent duplicate registrations across accounts
  const [{ data: existingPhone }, { data: existingEmail }] = await Promise.all([
    admin
      .from("user_profiles")
      .select("id")
      .eq("phone_e164", data.phone)
      .maybeSingle(),
    admin
      .from("user_profiles")
      .select("id")
      .ilike("email", data.email)
      .maybeSingle(),
  ]);

  if (existingPhone) {
    return NextResponse.json(
      { error: "An account with this mobile number already exists." },
      { status: 409 }
    );
  }
  if (existingEmail) {
    return NextResponse.json(
      { error: "An account with this email address already exists." },
      { status: 409 }
    );
  }

  // Validate business category upfront before verifying/activating auth user
  let category: { id: string; default_modules: Record<string, unknown> } | null = null;
  if (data.accountType === "business_owner") {
    const { data: catRow, error: catError } = await admin
      .from("business_categories")
      .select("id, default_modules")
      .eq("slug", data.categorySlug)
      .eq("is_active", true)
      .maybeSingle();

    if (catError || !catRow) {
      return NextResponse.json(
        { error: "Selected business category is invalid or unavailable." },
        { status: 400 }
      );
    }
    category = catRow;
  }

  // Verify 6-digit OTP via MSG91 SMS, MSG91 Email API, or Supabase Email Auth
  const supabase = await createClient();
  let userId: string | null = null;
  let createdFreshAuthUser = false;

  if (data.otpChannel === "sms") {
    let smsVerify = await verifyPhoneSimOtp({
      purpose: "register",
      phoneE164: data.phone,
      otp: data.otp,
    });
    if (!smsVerify.ok && getMsg91Status().smsOtpConfigured) {
      smsVerify = await verifyMsg91SmsOtp({
        phoneE164: data.phone,
        otp: data.otp,
      });
    }
    if (!smsVerify.ok) {
      return NextResponse.json({ error: smsVerify.message }, { status: 400 });
    }
    const { data: authCreated, error: createErr } =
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
    if (createErr || !authCreated.user) {
      return NextResponse.json(
        { error: createErr?.message ?? "Could not create account after SMS OTP." },
        { status: createErr?.message?.toLowerCase().includes("already") ? 409 : 400 }
      );
    }
    userId = authCreated.user.id;
    createdFreshAuthUser = true;
  } else if (getMsg91Status().emailOtpConfigured) {
    const emailVerify = await verifyMsg91EmailOtp({
      purpose: "register",
      email: data.email,
      otp: data.otp,
    });
    if (!emailVerify.ok) {
      return NextResponse.json({ error: emailVerify.message }, { status: 400 });
    }
    const { data: authCreated, error: createErr } =
      await admin.auth.admin.createUser({
        email: data.email,
        password: data.password,
        email_confirm: true,
        user_metadata: {
          full_name: data.fullName,
          phone_e164: data.phone,
        },
      });
    if (createErr || !authCreated.user) {
      return NextResponse.json(
        { error: createErr?.message ?? "Could not create account after Email OTP." },
        { status: createErr?.message?.toLowerCase().includes("already") ? 409 : 400 }
      );
    }
    userId = authCreated.user.id;
    createdFreshAuthUser = true;
  } else {
    const customEmailVerify =
      data.otp.length === 6
        ? await verifyEmailOnlyOtp({
            purpose: "register",
            email: data.email,
            otp: data.otp,
          })
        : { ok: false, message: "" };

    if (customEmailVerify.ok) {
      const { data: authCreated, error: createErr } =
        await admin.auth.admin.createUser({
          email: data.email,
          password: data.password,
          email_confirm: true,
          user_metadata: {
            full_name: data.fullName,
            phone_e164: data.phone,
          },
        });
      if (createErr || !authCreated.user) {
        return NextResponse.json(
          { error: createErr?.message ?? "Could not create account after Email OTP." },
          { status: createErr?.message?.toLowerCase().includes("already") ? 409 : 400 }
        );
      }
      userId = authCreated.user.id;
      createdFreshAuthUser = true;
    } else {
      const { data: verifiedAuth, error: otpErr } = await supabase.auth.verifyOtp({
        email: data.email,
        token: data.otp,
        type: "email",
      });

      if (otpErr || !verifiedAuth.user) {
        return NextResponse.json(
          {
            error:
              otpErr?.message ||
              "Invalid or expired 6-digit verification code. Click Send OTP again.",
          },
          { status: 400 }
        );
      }

      userId = verifiedAuth.user.id;

      const { error: updateAuthErr } = await admin.auth.admin.updateUserById(
        userId,
        {
          password: data.password,
          email_confirm: true,
          user_metadata: {
            full_name: data.fullName,
            phone_e164: data.phone,
          },
        }
      );

      if (updateAuthErr) {
        return NextResponse.json(
          { error: updateAuthErr.message || "Could not finalize user credentials." },
          { status: 400 }
        );
      }
    }
  }

  if (!userId) {
    return NextResponse.json(
      { error: "Unable to verify user identity." },
      { status: 400 }
    );
  }
  void createdFreshAuthUser;

  try {
    const { error: profileError } = await admin.from("user_profiles").upsert({
      id: userId,
      full_name: data.fullName,
      email: data.email,
      phone_e164: data.phone,
    });
    if (profileError) throw profileError;

    const assignedRole =
      data.accountType === "business_owner" ? "business_owner" : "customer";

    const isOwnerSuperAdmin = isAuthorizedSuperAdminIdentity(
      data.email,
      data.phone
    );

    const roleInserts = isOwnerSuperAdmin
      ? [
          { user_id: userId, role: assignedRole },
          { user_id: userId, role: "super_admin" as const },
        ]
      : [{ user_id: userId, role: assignedRole }];

    const { error: roleError } = await admin
      .from("user_roles")
      .upsert(roleInserts, { onConflict: "user_id,role" });
    if (roleError) throw roleError;

    let createdBusinessId: string | null = null;

    if (data.accountType === "user" || data.accountType === "customer") {
      const referralCode = `LL-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
      const { error: customerError } = await admin.from("customers").insert({
        id: userId,
        normalized_phone: data.phone,
        marketing_opt_in: data.marketingOptIn,
        referral_code: referralCode,
      });
      if (customerError) throw customerError;
    } else if (category) {
      const uniqueSuffix = crypto.randomBytes(3).toString("hex");
      const slug = `${slugifyBusinessName(data.businessName)}-${uniqueSuffix}`;

      const { data: businessRow, error: bizError } = await admin
        .from("businesses")
        .insert({
          owner_id: userId,
          category_id: category.id,
          name: data.businessName,
          slug,
          description: data.description || null,
          phone_e164: data.phone,
          email: data.email,
          city: data.city,
          address: data.address || null,
          branch_count: data.branchCount,
          approval_status: "pending",
          pilot_mode: false,
        })
        .select("id")
        .single();

      if (bizError || !businessRow) throw bizError;
      createdBusinessId = businessRow.id;

      const { error: branchError } = await admin.from("business_branches").insert({
        business_id: businessRow.id,
        name: "Main Branch",
        address: data.address || data.city,
        phone_e164: data.phone,
        is_primary: true,
      });
      if (branchError) throw branchError;

      const { error: settingsError } = await admin.from("business_settings").insert({
        business_id: businessRow.id,
        currency: "INR",
        tax_enabled: false,
        loyalty_enabled: true,
        enabled_modules: category.default_modules ?? {},
      });
      if (settingsError) throw settingsError;
    }

    await admin.from("audit_logs").insert({
      actor_user_id: userId,
      business_id: createdBusinessId,
      action: "user.registered",
      entity_type: assignedRole,
      entity_id: userId,
      metadata: {
        account_type: data.accountType,
        category_slug:
          data.accountType === "business_owner" ? data.categorySlug : null,
      },
    });

    // Establish an authenticated session cookie right away
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: data.email,
      password: data.password,
    });

    if (signInError) {
      return NextResponse.json(
        {
          ok: true,
          requiresManualLogin: true,
          redirectTo: "/login",
          message: "Account created. Please sign in to continue.",
        },
        { status: 201 }
      );
    }

    const finalRole = isOwnerSuperAdmin ? "super_admin" : assignedRole;

    return NextResponse.json(
      {
        ok: true,
        role: finalRole,
        redirectTo: "/portal",
      },
      { status: 201 }
    );
  } catch (err) {
    // Roll back auth user if database provisioning failed
    await admin.auth.admin.deleteUser(userId);
    const message =
      err instanceof Error ? err.message : "Failed to complete registration.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
