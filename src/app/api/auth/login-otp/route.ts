import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeIndianPhone } from "@/lib/auth/phone";
import { getMsg91Status, sendMsg91SmsOtp, verifyMsg91SmsOtp } from "@/lib/messaging/msg91";
import { sendPhoneSimOtp, verifyPhoneSimOtp } from "@/lib/messaging/phone-sim-otp";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServiceRoleEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

const sendLoginOtpSchema = z.object({
  action: z.literal("send"),
  phone: z
    .string()
    .trim()
    .transform((v) => normalizeIndianPhone(v))
    .refine((v): v is string => v !== null, {
      message: "Enter a valid 10-digit Indian mobile number.",
    }),
});

const verifyLoginOtpSchema = z.object({
  action: z.literal("verify"),
  phone: z
    .string()
    .trim()
    .transform((v) => normalizeIndianPhone(v))
    .refine((v): v is string => v !== null, {
      message: "Enter a valid 10-digit Indian mobile number.",
    }),
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit verification code."),
});

export async function POST(request: Request) {
  const rl = checkRateLimit(
    `login-otp:${getClientIp(request)}`,
    12,
    10 * 60 * 1000
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many OTP requests. Retry in ${rl.retryAfterSeconds}s.` },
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

  const admin = createAdminClient();

  if (body.action === "send") {
    const parsed = sendLoginOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Enter a valid mobile number." },
        { status: 400 }
      );
    }

    const { data: profile } = await admin
      .from("user_profiles")
      .select("id, email, is_active")
      .eq("phone_e164", parsed.data.phone)
      .maybeSingle();

    if (!profile?.email) {
      return NextResponse.json(
        { error: "No LocalLoop account is registered with that mobile number." },
        { status: 404 }
      );
    }
    if (profile.is_active === false) {
      return NextResponse.json(
        { error: "This account has been deactivated. Contact support." },
        { status: 403 }
      );
    }

    if (getMsg91Status().smsOtpConfigured) {
      const smsRes = await sendMsg91SmsOtp({
        phoneE164: parsed.data.phone,
        otpLength: 6,
        otpExpiryMinutes: 10,
      });
      if (!smsRes.ok) {
        return NextResponse.json({ error: smsRes.message }, { status: 400 });
      }
      return NextResponse.json({
        ok: true,
        message: `6-digit login OTP sent to ${parsed.data.phone} via MSG91.`,
      });
    }

    const simRes = await sendPhoneSimOtp({
      purpose: "login",
      phoneE164: parsed.data.phone,
    });
    if (!simRes.ok) {
      return NextResponse.json({ error: simRes.message }, { status: 400 });
    }
    return NextResponse.json({
      ok: true,
      mode: simRes.mode,
      message: simRes.message,
    });
  }

  if (body.action === "verify") {
    const parsed = verifyLoginOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid mobile OTP request." },
        { status: 400 }
      );
    }

    const { data: profile } = await admin
      .from("user_profiles")
      .select("id, email, is_active")
      .eq("phone_e164", parsed.data.phone)
      .maybeSingle();

    if (!profile?.email) {
      return NextResponse.json(
        { error: "Account not found for that mobile number." },
        { status: 404 }
      );
    }
    if (profile.is_active === false) {
      return NextResponse.json(
        { error: "This account has been deactivated." },
        { status: 403 }
      );
    }

    const verifyRes = getMsg91Status().smsOtpConfigured
      ? await verifyMsg91SmsOtp({
          phoneE164: parsed.data.phone,
          otp: parsed.data.otp,
        })
      : await verifyPhoneSimOtp({
          purpose: "login",
          phoneE164: parsed.data.phone,
          otp: parsed.data.otp,
        });

    if (!verifyRes.ok) {
      return NextResponse.json({ error: verifyRes.message }, { status: 400 });
    }

    const { data: linkData, error: linkErr } =
      await admin.auth.admin.generateLink({
        type: "magiclink",
        email: profile.email,
      });

    const hashedToken = linkData?.properties?.hashed_token;
    if (linkErr || !hashedToken) {
      return NextResponse.json(
        { error: linkErr?.message ?? "Could not establish login session." },
        { status: 500 }
      );
    }

    const supabase = await createClient();
    const { error: sessionErr } = await supabase.auth.verifyOtp({
      type: "email",
      token_hash: hashedToken,
    });

    if (sessionErr) {
      return NextResponse.json(
        { error: sessionErr.message || "Could not verify login session." },
        { status: 401 }
      );
    }

    return NextResponse.json({
      ok: true,
      redirectTo: "/portal",
    });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
