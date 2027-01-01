import { NextResponse } from "next/server";
import { z } from "zod";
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

const sendLoginOtpSchema = z
  .object({
    action: z.literal("send"),
    identifier: z.string().trim().optional(),
    phone: z.string().trim().optional(),
    channel: z.enum(["all", "sms", "email"]).default("all"),
  })
  .transform((d) => ({
    ...d,
    rawIdentifier: (d.identifier || d.phone || "").trim(),
  }))
  .refine((d) => d.rawIdentifier.length >= 3, {
    message: "Enter your registered email address or 10-digit mobile number.",
  });

const verifyLoginOtpSchema = z
  .object({
    action: z.literal("verify"),
    identifier: z.string().trim().optional(),
    phone: z.string().trim().optional(),
    otp: z
      .string()
      .trim()
      .regex(/^\d{6,8}$/, "Enter the 6 to 8-digit verification code."),
  })
  .transform((d) => ({
    ...d,
    rawIdentifier: (d.identifier || d.phone || "").trim(),
  }))
  .refine((d) => d.rawIdentifier.length >= 3, {
    message: "Enter your registered email address or 10-digit mobile number.",
  });

async function resolveProfileByIdentifier(
  rawIdentifier: string
): Promise<{
  ok: true;
  id: string;
  email: string;
  phoneE164: string | null;
} | {
  ok: false;
  error: string;
  status: number;
}> {
  const admin = createAdminClient();
  const isEmail = rawIdentifier.includes("@");

  if (isEmail) {
    const cleanEmail = rawIdentifier.toLowerCase();
    const { data: profile } = await admin
      .from("user_profiles")
      .select("id, email, phone_e164, is_active")
      .eq("email", cleanEmail)
      .maybeSingle();

    if (!profile?.email) {
      return {
        ok: false,
        error: "No LocalLoop account is registered with that email address.",
        status: 404,
      };
    }
    if (profile.is_active === false) {
      return {
        ok: false,
        error: "This account has been deactivated. Contact support.",
        status: 403,
      };
    }
    return {
      ok: true,
      id: profile.id,
      email: profile.email,
      phoneE164: profile.phone_e164 ?? null,
    };
  }

  const normalizedPhone = normalizeIndianPhone(rawIdentifier);
  if (!normalizedPhone) {
    return {
      ok: false,
      error: "Enter a valid registered email or 10-digit Indian mobile number.",
      status: 400,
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
      error: "No LocalLoop account is registered with that mobile number.",
      status: 404,
    };
  }
  if (profile.is_active === false) {
    return {
      ok: false,
      error: "This account has been deactivated. Contact support.",
      status: 403,
    };
  }

  return {
    ok: true,
    id: profile.id,
    email: profile.email,
    phoneE164: profile.phone_e164 ?? normalizedPhone,
  };
}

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
        { error: parsed.error.issues[0]?.message ?? "Invalid login OTP request." },
        { status: 400 }
      );
    }

    const resolved = await resolveProfileByIdentifier(parsed.data.rawIdentifier);
    if (!resolved.ok) {
      return NextResponse.json(
        { error: resolved.error },
        { status: resolved.status }
      );
    }

    const requestedChannel = parsed.data.channel;
    const isPhoneInput = !parsed.data.rawIdentifier.includes("@");

    // Try SMS + WhatsApp + Email together when mobile is available and email-only wasn't forced
    if (requestedChannel !== "email" && resolved.phoneE164) {
      const autoRes = await sendAutomatedPhoneOtp({
        purpose: "login",
        phoneE164: resolved.phoneE164,
        email: requestedChannel === "all" ? resolved.email : undefined,
      });
      if (autoRes.ok) {
        return NextResponse.json({
          ok: true,
          channels: autoRes.channels,
          message: autoRes.message,
        });
      }
      if (requestedChannel === "sms" && isPhoneInput) {
        return NextResponse.json({ error: autoRes.message }, { status: 503 });
      }
    }

    // Email OTP (MSG91 Email -> Resend Email -> Supabase Auth Email OTP fallback)
    if (getMsg91Status().emailOtpConfigured) {
      const msg91Res = await sendMsg91EmailOtp({
        purpose: "login",
        email: resolved.email,
      });
      if (msg91Res.ok) {
        return NextResponse.json({
          ok: true,
          message: `6-digit login OTP sent to ${resolved.email} via MSG91 Email.`,
        });
      }
    }

    const emailRes = await sendEmailOnlyOtp({
      purpose: "login",
      email: resolved.email,
    });
    if (emailRes.ok) {
      return NextResponse.json({
        ok: true,
        message: emailRes.message,
      });
    }

    const supabase = await createClient();
    const origin = resolvePublicOrigin(request);
    const { error: supaErr } = await supabase.auth.signInWithOtp({
      email: resolved.email,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: `${origin}/auth/callback?next=/portal`,
      },
    });
    if (supaErr) {
      return NextResponse.json(
        { error: supaErr.message || "Could not dispatch login OTP." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: `Verification code sent to ${resolved.email}. Enter the code from your inbox.`,
    });
  }

  if (body.action === "verify") {
    const parsed = verifyLoginOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid OTP request." },
        { status: 400 }
      );
    }

    const resolved = await resolveProfileByIdentifier(parsed.data.rawIdentifier);
    if (!resolved.ok) {
      return NextResponse.json(
        { error: resolved.error },
        { status: resolved.status }
      );
    }

    const otp = parsed.data.otp;
    let verified = false;
    let lastError = "Invalid or expired verification code.";

    if (resolved.phoneE164 && otp.length === 6) {
      const simRes = await verifyPhoneSimOtp({
        purpose: "login",
        phoneE164: resolved.phoneE164,
        otp,
      });
      if (simRes.ok) {
        verified = true;
      } else {
        lastError = simRes.message;
      }

      if (!verified && getMsg91Status().smsOtpConfigured) {
        const msgSms = await verifyMsg91SmsOtp({
          phoneE164: resolved.phoneE164,
          otp,
        });
        if (msgSms.ok) verified = true;
      }
    }

    if (!verified && otp.length === 6) {
      const emailOnlyRes = await verifyEmailOnlyOtp({
        purpose: "login",
        email: resolved.email,
        otp,
      });
      if (emailOnlyRes.ok) verified = true;
    }

    if (!verified && getMsg91Status().emailOtpConfigured) {
      const msgEmail = await verifyMsg91EmailOtp({
        purpose: "login",
        email: resolved.email,
        otp,
      });
      if (msgEmail.ok) verified = true;
    }

    const supabase = await createClient();
    if (!verified) {
      const { data: supaVerified, error: supaErr } =
        await supabase.auth.verifyOtp({
          email: resolved.email,
          token: otp,
          type: "email",
        });
      if (!supaErr && supaVerified.user) {
        return NextResponse.json({
          ok: true,
          redirectTo: "/portal",
        });
      }
      return NextResponse.json(
        { error: supaErr?.message || lastError },
        { status: 400 }
      );
    }

    const { data: linkData, error: linkErr } =
      await admin.auth.admin.generateLink({
        type: "magiclink",
        email: resolved.email,
      });

    const hashedToken = linkData?.properties?.hashed_token;
    if (linkErr || !hashedToken) {
      return NextResponse.json(
        { error: linkErr?.message ?? "Could not establish login session." },
        { status: 500 }
      );
    }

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
