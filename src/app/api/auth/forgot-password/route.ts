import { NextResponse } from "next/server";
import { normalizeIndianPhone } from "@/lib/auth/phone";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServiceRoleEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import {
  forgotPasswordResetSchema,
  forgotPasswordSendSchema,
} from "@/lib/validators/auth";

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const prefix = local.slice(0, 2);
  const suffix = local.length > 3 ? local.slice(-1) : "";
  return `${prefix}***${suffix}@${domain}`;
}

async function resolveAccountByIdentifier(identifier: string): Promise<{
  ok: true;
  userId: string;
  email: string;
} | { ok: false; status: number; error: string }> {
  const admin = createAdminClient();

  if (identifier.includes("@")) {
    const cleanEmail = identifier.trim().toLowerCase();
    const { data: profile } = await admin
      .from("user_profiles")
      .select("id, email, is_active")
      .ilike("email", cleanEmail)
      .maybeSingle();

    if (!profile?.email) {
      return {
        ok: false,
        status: 404,
        error: "No LocalLoop account found for that email address.",
      };
    }
    if (profile.is_active === false) {
      return {
        ok: false,
        status: 403,
        error: "This account is deactivated. Contact support.",
      };
    }
    return { ok: true, userId: profile.id, email: profile.email };
  }

  const normalizedPhone = normalizeIndianPhone(identifier);
  if (!normalizedPhone) {
    return {
      ok: false,
      status: 400,
      error: "Enter a valid email address or 10-digit Indian mobile number.",
    };
  }

  const { data: profile } = await admin
    .from("user_profiles")
    .select("id, email, is_active")
    .eq("phone_e164", normalizedPhone)
    .maybeSingle();

  if (!profile?.email) {
    return {
      ok: false,
      status: 404,
      error: "No LocalLoop account found for that mobile number.",
    };
  }
  if (profile.is_active === false) {
    return {
      ok: false,
      status: 403,
      error: "This account is deactivated. Contact support.",
    };
  }

  return { ok: true, userId: profile.id, email: profile.email };
}

export async function POST(request: Request) {
  const rl = checkRateLimit(
    `forgot-pwd:${getClientIp(request)}`,
    8,
    15 * 60 * 1000
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many password reset attempts. Retry in ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  if (!getSupabaseServiceRoleEnv().isConfigured) {
    return NextResponse.json(
      { error: "Server Supabase configuration is incomplete." },
      { status: 503 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (body.action === "send") {
    const parsed = forgotPasswordSendSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid identifier." },
        { status: 400 }
      );
    }

    const resolved = await resolveAccountByIdentifier(parsed.data.identifier);
    if (!resolved.ok) {
      return NextResponse.json(
        { error: resolved.error },
        { status: resolved.status }
      );
    }

    const supabase = await createClient();
    const { error: otpErr } = await supabase.auth.signInWithOtp({
      email: resolved.email,
      options: { shouldCreateUser: false },
    });

    if (otpErr) {
      return NextResponse.json(
        { error: otpErr.message || "Failed to send password reset code." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      maskedEmail: maskEmail(resolved.email),
      message: `6-digit verification code sent to ${maskEmail(resolved.email)}.`,
    });
  }

  if (body.action === "reset") {
    const parsed = forgotPasswordResetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid reset request." },
        { status: 400 }
      );
    }

    const resolved = await resolveAccountByIdentifier(parsed.data.identifier);
    if (!resolved.ok) {
      return NextResponse.json(
        { error: resolved.error },
        { status: resolved.status }
      );
    }

    const supabase = await createClient();
    const { data: otpData, error: verifyErr } = await supabase.auth.verifyOtp({
      email: resolved.email,
      token: parsed.data.otp,
      type: "email",
    });

    if (verifyErr || !otpData.user) {
      return NextResponse.json(
        {
          error:
            verifyErr?.message ||
            "Invalid or expired 6-digit verification code.",
        },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const { error: updErr } = await admin.auth.admin.updateUserById(
      otpData.user.id,
      { password: parsed.data.newPassword, email_confirm: true }
    );

    if (updErr) {
      return NextResponse.json(
        { error: updErr.message || "Could not update password." },
        { status: 500 }
      );
    }

    await admin.from("audit_logs").insert({
      actor_user_id: otpData.user.id,
      action: "auth.password_reset",
      entity_type: "user",
      entity_id: otpData.user.id,
      metadata: { method: "email_otp" },
    });

    await supabase.auth.signOut();

    return NextResponse.json({
      ok: true,
      message: "Password updated! Please sign in with your new password.",
    });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
