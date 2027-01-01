import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  getSupabasePublicEnv,
  getSupabaseServiceRoleEnv,
} from "@/lib/supabase/env";
import { normalizeIndianPhone } from "@/lib/auth/phone";
import { type AppRole } from "@/lib/auth/roles";
import { isAuthorizedSuperAdminIdentity } from "@/lib/auth/super-admin";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { loginSchema } from "@/lib/validators/auth";

export async function POST(request: Request) {
  const rl = checkRateLimit(
    `login:${getClientIp(request)}`,
    20,
    5 * 60 * 1000
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many login attempts. Retry in ${rl.retryAfterSeconds}s.` },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSeconds) },
      }
    );
  }

  const pubEnv = getSupabasePublicEnv();
  if (!pubEnv.isConfigured) {
    return NextResponse.json(
      {
        error:
          "Supabase is not configured. Add your Supabase keys to .env.local first.",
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

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid login credentials." },
      { status: 400 }
    );
  }

  const { identifier, password } = parsed.data;
  let resolvedEmail: string | null = null;

  if (identifier.includes("@")) {
    resolvedEmail = identifier.toLowerCase();
    if (getSupabaseServiceRoleEnv().isConfigured) {
      const admin = createAdminClient();
      const { data: emailProfile } = await admin
        .from("user_profiles")
        .select("is_active")
        .eq("email", resolvedEmail)
        .maybeSingle();

      if (emailProfile?.is_active === false) {
        return NextResponse.json(
          { error: "This account has been deactivated. Contact support." },
          { status: 403 }
        );
      }
    }
  } else {
    const normalizedPhone = normalizeIndianPhone(identifier);
    if (!normalizedPhone) {
      return NextResponse.json(
        { error: "Enter a valid email address or 10-digit Indian mobile number." },
        { status: 400 }
      );
    }

    const svcEnv = getSupabaseServiceRoleEnv();
    if (!svcEnv.isConfigured) {
      return NextResponse.json(
        {
          error:
            "Mobile number login requires SUPABASE_SERVICE_ROLE_KEY in .env.local. You can sign in using your email address.",
        },
        { status: 503 }
      );
    }

    const admin = createAdminClient();
    const { data: profile } = await admin
      .from("user_profiles")
      .select("email, is_active")
      .eq("phone_e164", normalizedPhone)
      .maybeSingle();

    if (!profile?.email) {
      return NextResponse.json(
        { error: "Invalid mobile number or password." },
        { status: 401 }
      );
    }

    if (profile.is_active === false) {
      return NextResponse.json(
        { error: "This account has been deactivated. Contact support." },
        { status: 403 }
      );
    }

    resolvedEmail = profile.email;
  }

  if (!resolvedEmail) {
    return NextResponse.json(
      { error: "Unable to resolve account email." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data: signInData, error: signInError } =
    await supabase.auth.signInWithPassword({
      email: resolvedEmail,
      password,
    });

  if (signInError || !signInData.user) {
    return NextResponse.json(
      { error: "Invalid email/mobile number or password." },
      { status: 401 }
    );
  }

  const { data: profileRow } = await supabase
    .from("user_profiles")
    .select("email, phone_e164")
    .eq("id", signInData.user.id)
    .maybeSingle();

  const resolvedAcctEmail = profileRow?.email ?? signInData.user.email ?? null;
  const resolvedAcctPhone =
    profileRow?.phone_e164 ??
    (typeof signInData.user.user_metadata?.phone_e164 === "string"
      ? signInData.user.user_metadata.phone_e164
      : null);

  const canBeSuperAdmin = isAuthorizedSuperAdminIdentity(
    resolvedAcctEmail,
    resolvedAcctPhone
  );

  // If the exclusive Super Admin logs in with their verified email + mobile, ensure role row exists.
  if (canBeSuperAdmin && getSupabaseServiceRoleEnv().isConfigured) {
    const admin = createAdminClient();
    await admin
      .from("user_roles")
      .upsert(
        { user_id: signInData.user.id, role: "super_admin" },
        { onConflict: "user_id,role" }
      );
  }

  const { data: roleRows } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", signInData.user.id);

  const roles = (roleRows ?? [])
    .map((r) => r.role as AppRole)
    .filter((r) => (r === "super_admin" ? canBeSuperAdmin : true));

  return NextResponse.json({
    ok: true,
    roles,
    redirectTo: "/portal",
  });
}
