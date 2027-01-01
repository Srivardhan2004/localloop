"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";

export function RegisterForm({
  smsOtpConfigured = false,
}: {
  smsOtpConfigured?: boolean;
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [otpChannel, setOtpChannel] = useState<"sms" | "email">(
    smsOtpConfigured ? "sms" : "email"
  );
  const [otp, setOtp] = useState("");
  const [otpSending, setOtpSending] = useState(false);
  const [otpStatus, setOtpStatus] = useState<string | null>(null);
  const [password, setPassword] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSendOtp(channel: "sms" | "email") {
    setError(null);
    setOtpStatus(null);
    setOtpChannel(channel);
    if (channel === "email" && !email.trim()) {
      setError("Enter your email address before requesting Email OTP.");
      return;
    }
    if (channel === "sms" && !phone.trim()) {
      setError(
        "Enter your 10-digit Indian mobile number before requesting SMS OTP."
      );
      return;
    }
    setOtpSending(true);
    try {
      const res = await fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim() ? email : undefined,
          phone: phone.trim() ? phone : undefined,
          channel,
        }),
      });
      const data = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to send verification OTP.");
        return;
      }
      setOtpStatus(
        data.message ?? `6-digit ${channel.toUpperCase()} OTP sent.`
      );
    } catch {
      setError("Network error while sending OTP.");
    } finally {
      setOtpSending(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountType: "user",
          fullName,
          phone,
          email,
          otpChannel,
          otp,
          password,
          marketingOptIn: false,
        }),
      });

      const result = (await res.json()) as {
        error?: string;
        redirectTo?: string;
      };

      if (!res.ok) {
        setError(result.error ?? "Registration failed.");
        return;
      }

      router.push(result.redirectTo ?? "/portal");
      router.refresh();
    } catch {
      setError("Network error during registration. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
          Full name
        </label>
        <Input
          type="text"
          placeholder="e.g. Ramesh Kumar"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
        />
      </div>

      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
          Mobile number
        </label>
        <Input
          type="tel"
          placeholder="10-digit mobile (9876543210)"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          required
        />
      </div>

      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
          Email address
        </label>
        <Input
          type="email"
          placeholder="name@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <div className="flex flex-wrap gap-2 pt-1">
          <Button
            type="button"
            variant={otpChannel === "sms" ? "primary" : "outline"}
            size="sm"
            disabled={otpSending}
            onClick={() => handleSendOtp("sms")}
          >
            {otpSending && otpChannel === "sms"
              ? "Sending SMS & WhatsApp..."
              : "Send SMS & WhatsApp OTP"}
          </Button>
          <Button
            type="button"
            variant={otpChannel === "email" ? "primary" : "outline"}
            size="sm"
            disabled={otpSending}
            onClick={() => handleSendOtp("email")}
          >
            {otpSending && otpChannel === "email"
              ? "Sending Email..."
              : "Send Email OTP"}
          </Button>
        </div>
        {otpStatus && (
          <p className="text-xs text-emerald-700 dark:text-emerald-300">
            {otpStatus}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
          Verification Code ({otpChannel.toUpperCase()} OTP)
        </label>
        <Input
          type="text"
          inputMode="numeric"
          maxLength={8}
          placeholder={`Enter ${otpChannel === "sms" ? "6-digit SMS" : "6–8 digit Email"} OTP`}
          value={otp}
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 8))}
          required
        />
        <p className="text-[11px] text-slate-500">
          Automatically dispatches your 6-digit OTP via Mobile SMS &amp;
          WhatsApp (or Email OTP) with zero wait.
        </p>
      </div>

      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
          Password
        </label>
        <PasswordInput
          placeholder="Minimum 8 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={8}
          required
        />
      </div>

      <Button type="submit" className="w-full" disabled={submitting}>
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Creating account...
          </>
        ) : (
          <>
            <UserPlus className="h-4 w-4" />
            Verify OTP &amp; Continue
          </>
        )}
      </Button>

      <p className="text-center text-sm text-slate-600 dark:text-slate-400">
        Already registered?{" "}
        <Link
          href="/login"
          className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
        >
          Sign in here
        </Link>
      </p>
    </form>
  );
}
