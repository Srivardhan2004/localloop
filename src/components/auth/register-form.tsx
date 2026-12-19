"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Building2, Loader2, UserRound, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface CategoryOption {
  id: string;
  slug: string;
  name: string;
  group_name: string;
}

type AccountType = "business_owner" | "customer";

export function RegisterForm({
  defaultType = "business_owner",
}: {
  defaultType?: AccountType;
}) {
  const router = useRouter();
  const [accountType, setAccountType] = useState<AccountType>(defaultType);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [loadingCategories, setLoadingCategories] = useState(true);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [otpChannel, setOtpChannel] = useState<"email" | "sms">("sms");
  const [otp, setOtp] = useState("");
  const [otpSending, setOtpSending] = useState(false);
  const [otpStatus, setOtpStatus] = useState<string | null>(null);
  const [password, setPassword] = useState("");

  // Business owner fields
  const [businessName, setBusinessName] = useState("");
  const [categorySlug, setCategorySlug] = useState("grocery");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [branchCount, setBranchCount] = useState("1");

  // Customer fields
  const [marketingOptIn, setMarketingOptIn] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadCategories() {
      try {
        const res = await fetch("/api/categories");
        const data = (await res.json()) as {
          categories?: CategoryOption[];
          error?: string;
        };
        if (!active) return;
        if (!res.ok) {
          setCategoriesError(
            data.error ?? "Database categories unavailable until Supabase is connected."
          );
          return;
        }
        const list = data.categories ?? [];
        setCategories(list);
        if (list.length > 0 && !list.some((c) => c.slug === categorySlug)) {
          setCategorySlug(list[0].slug);
        }
      } catch {
        if (active) {
          setCategoriesError("Unable to load categories from server.");
        }
      } finally {
        if (active) setLoadingCategories(false);
      }
    }
    loadCategories();
    return () => {
      active = false;
    };
  }, [categorySlug]);

  async function handleSendOtp(channel: "sms" | "email") {
    setError(null);
    setOtpStatus(null);
    setOtpChannel(channel);
    if (channel === "email" && !email.trim()) {
      setError("Enter your email address before requesting Email OTP.");
      return;
    }
    if (channel === "sms" && !phone.trim()) {
      setError("Enter your 10-digit Indian mobile number before requesting SMS OTP.");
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
      const payload =
        accountType === "customer"
          ? {
              accountType: "customer" as const,
              fullName,
              phone,
              email,
              otpChannel,
              otp,
              password,
              marketingOptIn,
            }
          : {
              accountType: "business_owner" as const,
              fullName,
              phone,
              email,
              otpChannel,
              otp,
              password,
              businessName,
              categorySlug,
              city,
              address,
              branchCount: Number(branchCount) || 1,
            };

      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = (await res.json()) as {
        error?: string;
        redirectTo?: string;
      };

      if (!res.ok) {
        setError(result.error ?? "Registration failed.");
        return;
      }

      router.push(result.redirectTo ?? "/");
      router.refresh();
    } catch {
      setError("Network error during registration. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Account Type Selector */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setAccountType("business_owner")}
          className={cn(
            "flex flex-col items-start gap-1 rounded-xl border p-3.5 text-left transition-all cursor-pointer",
            accountType === "business_owner"
              ? "border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-600/20 dark:border-indigo-400 dark:bg-indigo-950/40"
              : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
          )}
        >
          <Building2 className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <span className="text-sm font-semibold">Business Owner</span>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Shop, salon, car wash or gym
          </span>
        </button>

        <button
          type="button"
          onClick={() => setAccountType("customer")}
          className={cn(
            "flex flex-col items-start gap-1 rounded-xl border p-3.5 text-left transition-all cursor-pointer",
            accountType === "customer"
              ? "border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-600/20 dark:border-indigo-400 dark:bg-indigo-950/40"
              : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
          )}
        >
          <UserRound className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <span className="text-sm font-semibold">Customer</span>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Loyalty cards, QR & offers
          </span>
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {accountType === "business_owner" && categoriesError && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{categoriesError}</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            {accountType === "business_owner" ? "Owner full name" : "Full name"}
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
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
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
                ? "Sending SMS..."
                : "Send Mobile SMS OTP"}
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
            Verification Code (6-digit {otpChannel.toUpperCase()} OTP)
          </label>
          <Input
            type="text"
            inputMode="numeric"
            maxLength={6}
            placeholder={`Enter 6-digit ${otpChannel === "sms" ? "SMS" : "Email"} OTP`}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
            required
          />
          <p className="text-[11px] text-slate-500">
            Powered by MSG91 OTP v5 (Mobile SMS &amp; Email) with automatic
            Supabase Email OTP fallback.
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
          Password
        </label>
        <Input
          type="password"
          placeholder="Minimum 8 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={8}
          required
        />
      </div>

      {accountType === "business_owner" ? (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Business Details (Free Pilot Enabled)
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Business name
              </label>
              <Input
                type="text"
                placeholder="e.g. Sri Sai Kirana Mart"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Business category
              </label>
              <select
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                disabled={loadingCategories || categories.length === 0}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                required
              >
                {loadingCategories ? (
                  <option value="">Loading categories...</option>
                ) : categories.length === 0 ? (
                  <option value="">Connect Supabase to load categories</option>
                ) : (
                  categories.map((cat) => (
                    <option key={cat.id} value={cat.slug}>
                      {cat.name} ({cat.group_name})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                City / Town
              </label>
              <Input
                type="text"
                placeholder="e.g. Korutla / Jagtial"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Branches
              </label>
              <Input
                type="number"
                min={1}
                max={100}
                value={branchCount}
                onChange={(e) => setBranchCount(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Street address (optional)
            </label>
            <Input
              type="text"
              placeholder="Shop no, main road, landmark"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
        </div>
      ) : (
        <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm dark:border-slate-800 dark:bg-slate-900/50 cursor-pointer">
          <input
            type="checkbox"
            checked={marketingOptIn}
            onChange={(e) => setMarketingOptIn(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <span className="text-slate-600 dark:text-slate-300">
            I consent to receive loyalty updates, clearance alerts, and special
            offers from businesses I join (you can opt out anytime).
          </span>
        </label>
      )}

      <Button type="submit" className="w-full" disabled={submitting}>
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Creating account...
          </>
        ) : (
          <>
            <UserPlus className="h-4 w-4" />
            {accountType === "business_owner"
              ? "Register Business (Free Pilot)"
              : "Create Customer Account"}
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
