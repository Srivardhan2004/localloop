"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  LogIn,
  Smartphone,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface LoginFormProps {
  nextPath?: string | null;
  resetSuccess?: boolean;
}

export function LoginForm({ nextPath, resetSuccess = false }: LoginFormProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"password" | "otp">("password");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  const [otpPhone, setOtpPhone] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const safeNext =
    nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
      ? nextPath
      : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });

      const payload = (await res.json()) as {
        error?: string;
        redirectTo?: string;
      };

      if (!res.ok) {
        setError(payload.error ?? "Unable to sign in.");
        return;
      }

      router.push(safeNext ?? payload.redirectTo ?? "/");
      router.refresh();
    } catch {
      setError("Network error while signing in. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSendLoginOtp() {
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", phone: otpPhone }),
      });
      const payload = (await res.json()) as {
        error?: string;
        message?: string;
      };
      if (!res.ok) {
        setError(payload.error ?? "Could not send login OTP.");
        return;
      }
      setOtpSent(true);
      setNotice(payload.message ?? "6-digit OTP generated for your mobile.");
    } catch {
      setError("Network error requesting login OTP.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyLoginOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify",
          phone: otpPhone,
          otp: otpCode,
        }),
      });
      const payload = (await res.json()) as {
        error?: string;
        redirectTo?: string;
      };
      if (!res.ok) {
        setError(payload.error ?? "Invalid or expired OTP.");
        return;
      }

      router.push(safeNext ?? payload.redirectTo ?? "/portal");
      router.refresh();
    } catch {
      setError("Network error verifying login OTP.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          size="sm"
          variant={mode === "password" ? "primary" : "outline"}
          onClick={() => {
            setMode("password");
            setError(null);
            setNotice(null);
          }}
        >
          <LogIn className="h-3.5 w-3.5" />
          Password Sign In
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mode === "otp" ? "primary" : "outline"}
          onClick={() => {
            setMode("otp");
            setError(null);
            setNotice(null);
          }}
        >
          <Smartphone className="h-3.5 w-3.5" />
          SMS / WhatsApp OTP
        </Button>
      </div>

      {resetSuccess && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
          Your password was updated. Sign in with your new password.
        </div>
      )}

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

      {mode === "password" ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="identifier"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Email address or mobile number
            </label>
            <Input
              id="identifier"
              type="text"
              autoComplete="username"
              placeholder="owner@shop.in or 8919655002"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="password"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Forgot password?
              </Link>
            </div>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="Minimum 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Signing in...
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4" />
                Sign in to LocalLoop
              </>
            )}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleVerifyLoginOtp} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              10-Digit Mobile Number
            </label>
            <div className="flex gap-2">
              <Input
                type="tel"
                placeholder="e.g. 8919655002"
                value={otpPhone}
                onChange={(e) => setOtpPhone(e.target.value)}
                required
              />
              <Button
                type="button"
                variant="outline"
                disabled={loading || !otpPhone.trim()}
                onClick={() => void handleSendLoginOtp()}
              >
                {otpSent ? "Resend" : "Send OTP"}
              </Button>
            </div>
            <p className="text-[11px] text-slate-500">
              Automatically sends a 6-digit OTP via SMS &amp; WhatsApp directly
              to your mobile number.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              6-Digit Verification Code
            </label>
            <Input
              type="text"
              inputMode="numeric"
              maxLength={6}
              placeholder="Enter 6-digit OTP"
              value={otpCode}
              onChange={(e) =>
                setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              required
            />
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Verifying...
              </>
            ) : (
              <>
                <Smartphone className="h-4 w-4" />
                Verify Mobile OTP &amp; Sign In
              </>
            )}
          </Button>
        </form>
      )}

      <p className="text-center text-sm text-slate-600 dark:text-slate-400">
        New to LocalLoop?{" "}
        <Link
          href="/register"
          className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}
