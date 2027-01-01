import { NextResponse } from "next/server";
import { normalizeIndianPhone } from "@/lib/auth/phone";
import {
  getMsg91Status,
  sendMsg91EmailOtp,
  verifyMsg91EmailOtp,
  verifyMsg91SmsOtp,
} from "@/lib/messaging/msg91";
import {
  sendAutomatedPhoneOtp,
  sendEmailOnlyOtp,
  verifyEmailOnlyOtp,
  verifyPhoneSimOtp,
} from "@/lib/messaging/phone-sim-otp";
import { resolvePublicOrigin } from "@/lib/sales/receipt-token";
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

function maskPhone(phoneE164: string): string {
  if (phoneE164.length < 6) return "***";
  return `${phoneE164.slice(0, 4)}****${phoneE164.slice(-4)}`;
}

async function resolveAccountByIdentifier(identifier: string): Promise<
  | { ok: true; userId: string; email: string; phoneE164: string | null }
  | { ok: false; status: number; error: string }
> {
  const admin = createAdminClient();

  if (identifier.includes("@")) {
    const cleanEmail = identifier.trim().toLowerCase();
    const { data: profile } = await admin
      .from("user_profiles")
      .select("id, email, phone_e164, is_active")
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
    return {
      ok: true,
      userId: profile.id,
      email: profile.email,
      phoneE164: profile.phone_e164 ?? null,
    };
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
    .select("id, email, phone_e164, is_active")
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

  return {
    ok: true,
    userId: profile.id,
    email: profile.email,
    phoneE164: profile.phone_e164 ?? normalizedPhone,
  };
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

    const effectiveChannel = parsed.data.channel;

    if (effectiveChannel === "sms") {
      if (!resolved.phoneE164) {
        return NextResponse.json(
          { error: "No mobile number linked to this account. Use Email OTP." },
          { status: 400 }
        );
      }

      const autoRes = await sendAutomatedPhoneOtp({
        purpose: "reset",
        phoneE164: resolved.phoneE164,
        email: resolved.email,
      });
      if (!autoRes.ok) {
        return NextResponse.json({ error: autoRes.message }, { status: 503 });
      }
      return NextResponse.json({
        ok: true,
        channel: "sms",
        channels: autoRes.channels,
        maskedDestination: maskPhone(resolved.phoneE164),
        message: autoRes.message,
      });
    }

    if (getMsg91Status().emailOtpConfigured) {
      const emailRes = await sendMsg91EmailOtp({
        purpose: "reset",
        email: resolved.email,
      });
      if (!emailRes.ok) {
        return NextResponse.json({ error: emailRes.message }, { status: 400 });
      }
      return NextResponse.json({
        ok: true,
        channel: "email",
        maskedDestination: maskEmail(resolved.email),
        message: `6-digit Email OTP sent to ${maskEmail(resolved.email)} via MSG91.`,
      });
    }

    const customEmailOtp = await sendEmailOnlyOtp({
      purpose: "reset",
      email: resolved.email,
    });
    if (customEmailOtp.ok) {
      return NextResponse.json({
        ok: true,
        channel: "email",
        maskedDestination: maskEmail(resolved.email),
        message: `6-digit Email OTP sent to ${maskEmail(resolved.email)}. Enter the code below to reset your password.`,
      });
    }

    const supabase = await createClient();
    const origin = resolvePublicOrigin(request);
    const { error: otpErr } = await supabase.auth.signInWithOtp({
      email: resolved.email,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent("/forgot-password?verified=1")}`,
      },
    });

    if (otpErr) {
      return NextResponse.json(
        { error: otpErr.message || "Failed to send password reset code." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      channel: "email",
      maskedDestination: maskEmail(resolved.email),
      message: `Verification email sent to ${maskEmail(resolved.email)}. Enter the 6-digit code OR click the verification link in your email inbox.`,
    });
  }

  if (body.action === "complete_session_reset") {
    const newPassword =
      typeof body.newPassword === "string" ? body.newPassword : "";
    if (newPassword.length < 8 || newPassword.length > 72) {
      return NextResponse.json(
        { error: "New password must be between 8 and 72 characters." },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      return NextResponse.json(
        {
          error:
            "Verification link session expired. Request a new password reset email.",
        },
        { status: 401 }
      );
    }

    const admin = createAdminClient();
    const { error: updErr } = await admin.auth.admin.updateUserById(user.id, {
      password: newPassword,
      email_confirm: true,
    });

    if (updErr) {
      return NextResponse.json(
        { error: updErr.message || "Could not update password." },
        { status: 500 }
      );
    }

    await admin.from("audit_logs").insert({
      actor_user_id: user.id,
      action: "auth.password_reset",
      entity_type: "user",
      entity_id: user.id,
      metadata: { method: "email_link" },
    });

    await supabase.auth.signOut();

    return NextResponse.json({
      ok: true,
      message: "Password updated! Please sign in with your new password.",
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

    if (parsed.data.channel === "sms") {
      if (!resolved.phoneE164) {
        return NextResponse.json(
          { error: "No mobile number linked to this account." },
          { status: 400 }
        );
      }
      let smsVerify = await verifyPhoneSimOtp({
        purpose: "reset",
        phoneE164: resolved.phoneE164,
        otp: parsed.data.otp,
      });
      if (!smsVerify.ok && getMsg91Status().smsOtpConfigured) {
        smsVerify = await verifyMsg91SmsOtp({
          phoneE164: resolved.phoneE164,
          otp: parsed.data.otp,
        });
      }
      if (!smsVerify.ok) {
        return NextResponse.json({ error: smsVerify.message }, { status: 400 });
      }
    } else if (getMsg91Status().emailOtpConfigured) {
      const emailVerify = await verifyMsg91EmailOtp({
        purpose: "reset",
        email: resolved.email,
        otp: parsed.data.otp,
      });
      if (!emailVerify.ok) {
        return NextResponse.json(
          { error: emailVerify.message },
          { status: 400 }
        );
      }
    } else {
      const customVerify =
        parsed.data.otp.length === 6
          ? await verifyEmailOnlyOtp({
              purpose: "reset",
              email: resolved.email,
              otp: parsed.data.otp,
            })
          : { ok: false, message: "" };
      if (!customVerify.ok) {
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
                "Invalid or expired verification code.",
            },
            { status: 400 }
          );
        }
      }
    }

    const admin = createAdminClient();
    const { error: updErr } = await admin.auth.admin.updateUserById(
      resolved.userId,
      { password: parsed.data.newPassword, email_confirm: true }
    );

    if (updErr) {
      return NextResponse.json(
        { error: updErr.message || "Could not update password." },
        { status: 500 }
      );
    }

    await admin.from("audit_logs").insert({
      actor_user_id: resolved.userId,
      action: "auth.password_reset",
      entity_type: "user",
      entity_id: resolved.userId,
      metadata: { method: parsed.data.channel },
    });

    await supabase.auth.signOut();

    return NextResponse.json({
      ok: true,
      message: "Password updated! Please sign in with your new password.",
    });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
