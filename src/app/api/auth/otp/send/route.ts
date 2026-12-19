import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServiceRoleEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { sendSignupOtpSchema } from "@/lib/validators/auth";

export async function POST(request: Request) {
  const rl = checkRateLimit(
    `otp-send:${getClientIp(request)}`,
    6,
    15 * 60 * 1000
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many OTP requests. Retry in ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const env = getSupabaseServiceRoleEnv();
  if (!env.isConfigured) {
    return NextResponse.json(
      { error: "Server Supabase configuration is incomplete." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = sendSignupOtpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Enter a valid email address." },
      { status: 400 }
    );
  }

  const { email, phone, channel } = parsed.data;
  const admin = createAdminClient();

  // Check if a completed profile already owns this email or mobile
  const { data: existingEmailProfile } = await admin
    .from("user_profiles")
    .select("id")
    .ilike("email", email)
    .maybeSingle();

  if (existingEmailProfile) {
    return NextResponse.json(
      { error: "An account with this email already exists. Please sign in or reset password." },
      { status: 409 }
    );
  }

  if (phone) {
    const { data: existingPhoneProfile } = await admin
      .from("user_profiles")
      .select("id")
      .eq("phone_e164", phone)
      .maybeSingle();

    if (existingPhoneProfile) {
      return NextResponse.json(
        { error: "An account with this mobile number already exists. Please sign in or reset password." },
        { status: 409 }
      );
    }
  }

  const supabase = await createClient();

  if (channel === "sms") {
    if (!phone) {
      return NextResponse.json(
        { error: "Enter a valid 10-digit Indian mobile number for SMS OTP." },
        { status: 400 }
      );
    }
    const { error: smsErr } = await supabase.auth.signInWithOtp({ phone });
    if (smsErr) {
      return NextResponse.json(
        {
          error:
            `SMS OTP is unavailable (${smsErr.message}). Configure Twilio/MSG91 in Supabase Phone Auth, or use Email OTP verification.`,
        },
        { status: 400 }
      );
    }
    return NextResponse.json({
      ok: true,
      channel: "sms",
      message: `6-digit SMS verification code sent to ${phone}.`,
    });
  }

  const { error: otpError } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
    },
  });

  if (otpError) {
    return NextResponse.json(
      { error: otpError.message || "Could not send verification email code." },
      { status: 400 }
    );
  }

  return NextResponse.json({
    ok: true,
    channel: "email",
    message: `6-digit verification code sent to ${email}. Check inbox & spam folder.`,
  });
}
