import { NextResponse } from "next/server";
import {
  getMsg91Status,
  sendMsg91EmailOtp,
  sendMsg91SmsOtp,
} from "@/lib/messaging/msg91";
import { sendPhoneSimOtp } from "@/lib/messaging/phone-sim-otp";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServiceRoleEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { sendSignupOtpSchema } from "@/lib/validators/auth";

export async function POST(request: Request) {
  const rl = checkRateLimit(
    `otp-send:${getClientIp(request)}`,
    8,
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
      { error: parsed.error.issues[0]?.message ?? "Enter a valid email or mobile." },
      { status: 400 }
    );
  }

  const { email, phone, channel } = parsed.data;
  const admin = createAdminClient();

  if (email) {
    const { data: existingEmailProfile } = await admin
      .from("user_profiles")
      .select("id")
      .ilike("email", email)
      .maybeSingle();

    if (existingEmailProfile) {
      return NextResponse.json(
        {
          error:
            "An account with this email already exists. Please sign in or reset password.",
        },
        { status: 409 }
      );
    }
  }

  if (phone) {
    const { data: existingPhoneProfile } = await admin
      .from("user_profiles")
      .select("id")
      .eq("phone_e164", phone)
      .maybeSingle();

    if (existingPhoneProfile) {
      return NextResponse.json(
        {
          error:
            "An account with this mobile number already exists. Please sign in or reset password.",
        },
        { status: 409 }
      );
    }
  }

  if (channel === "sms") {
    if (!phone) {
      return NextResponse.json(
        { error: "Enter a valid 10-digit Indian mobile number first." },
        { status: 400 }
      );
    }
    if (getMsg91Status().smsOtpConfigured) {
      const smsRes = await sendMsg91SmsOtp({
        phoneE164: phone,
        otpLength: 6,
        otpExpiryMinutes: 10,
      });
      if (!smsRes.ok) {
        return NextResponse.json({ error: smsRes.message }, { status: 400 });
      }
      return NextResponse.json({
        ok: true,
        channel: "sms",
        provider: "msg91",
        message: `6-digit SMS OTP sent to ${phone} via MSG91.`,
      });
    }

    const simRes = await sendPhoneSimOtp({
      purpose: "register",
      phoneE164: phone,
    });
    if (!simRes.ok) {
      return NextResponse.json({ error: simRes.message }, { status: 400 });
    }
    return NextResponse.json({
      ok: true,
      channel: "sms",
      provider: simRes.mode,
      message: simRes.message,
    });
  }

  if (!email) {
    return NextResponse.json(
      { error: "Enter a valid email address for Email OTP." },
      { status: 400 }
    );
  }

  const msg91 = getMsg91Status();
  if (msg91.emailOtpConfigured) {
    const emailRes = await sendMsg91EmailOtp({
      purpose: "register",
      email,
    });
    if (!emailRes.ok) {
      return NextResponse.json({ error: emailRes.message }, { status: 400 });
    }
    return NextResponse.json({
      ok: true,
      channel: "email",
      provider: "msg91",
      message: `6-digit Email OTP sent to ${email} via MSG91.`,
    });
  }

  const supabase = await createClient();
  const { error: otpError } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true },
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
    provider: "supabase",
    message: `6-digit verification code sent to ${email}. Check inbox & spam folder.`,
  });
}
