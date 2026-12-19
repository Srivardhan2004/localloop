"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, KeyRound, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ForgotPasswordForm() {
  const router = useRouter();
  const [step, setStep] = useState<"request" | "reset">("request");
  const [identifier, setIdentifier] = useState("");
  const [channel, setChannel] = useState<"sms" | "email">("sms");
  const [maskedDestination, setMaskedDestination] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", identifier, channel }),
      });
      const data = (await res.json()) as {
        error?: string;
        message?: string;
        maskedDestination?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Failed to send verification code.");
        return;
      }
      setMaskedDestination(data.maskedDestination ?? null);
      setNotice(data.message ?? "6-digit verification code sent.");
      setStep("reset");
    } catch {
      setError("Network error requesting reset code.");
    } finally {
      setBusy(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reset",
          identifier,
          channel,
          otp,
          newPassword,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to reset password.");
        return;
      }
      router.push("/login?reset=1");
      router.refresh();
    } catch {
      setError("Network error resetting password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {step === "request" ? (
        <form onSubmit={handleSendOtp} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Registered Email Address or 10-Digit Mobile Number
            </label>
            <Input
              type="text"
              placeholder="e.g. 8919655002 or name@gmail.com"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={channel === "sms" ? "primary" : "outline"}
              size="sm"
              onClick={() => setChannel("sms")}
            >
              MSG91 Mobile SMS OTP
            </Button>
            <Button
              type="button"
              variant={channel === "email" ? "primary" : "outline"}
              size="sm"
              onClick={() => setChannel("email")}
            >
              Email OTP
            </Button>
          </div>

          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Sending OTP...
              </>
            ) : (
              `Send 6-Digit ${channel === "sms" ? "SMS" : "Email"} OTP`
            )}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleResetPassword} className="space-y-4">
          {maskedDestination && (
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Verification code sent to <strong>{maskedDestination}</strong> via{" "}
              {channel.toUpperCase()}.
            </p>
          )}
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              6-Digit Verification OTP
            </label>
            <Input
              type="text"
              inputMode="numeric"
              maxLength={6}
              placeholder="Enter 6-digit code"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
              required
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              New Password
            </label>
            <Input
              type="password"
              minLength={8}
              placeholder="Minimum 8 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Confirm New Password
            </label>
            <Input
              type="password"
              minLength={8}
              placeholder="Re-enter new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1" disabled={busy}>
              <KeyRound className="h-4 w-4" />
              {busy ? "Resetting..." : "Verify OTP & Set New Password"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep("request")}
            >
              Back
            </Button>
          </div>
        </form>
      )}

      <p className="text-center text-sm text-slate-600 dark:text-slate-400">
        Remembered your password?{" "}
        <Link
          href="/login"
          className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
        >
          Back to Sign in
        </Link>
      </p>
    </div>
  );
}
