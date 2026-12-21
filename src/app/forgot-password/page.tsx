import Link from "next/link";
import { Store } from "lucide-react";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { getMsg91Status } from "@/lib/messaging/msg91-helpers";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ verified?: string }>;
}) {
  const params = await searchParams;
  const { smsOtpConfigured } = getMsg91Status();

  let verifiedEmail: string | null = null;
  if (params.verified === "1") {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user?.email) {
        verifiedEmail = user.email;
      }
    } catch {
      verifiedEmail = null;
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="mb-6 flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
          <Store className="h-5 w-5" />
        </div>
        <div>
          <Link href="/" className="text-xl font-bold tracking-tight">
            LocalLoop
          </Link>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Account Recovery via Verified Email / Mobile
          </p>
        </div>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <h1 className="text-xl font-semibold">Reset your password</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Enter your registered email or 10-digit mobile number to receive a
            verification email{smsOtpConfigured ? " or SMS OTP" : ""}.
          </p>
        </CardHeader>
        <CardContent>
          <ForgotPasswordForm
            smsOtpConfigured={smsOtpConfigured}
            verifiedLinkEmail={verifiedEmail}
          />
        </CardContent>
      </Card>
    </main>
  );
}
