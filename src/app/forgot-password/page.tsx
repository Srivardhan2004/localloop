import Link from "next/link";
import { Store } from "lucide-react";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export const instant = false;

export default function ForgotPasswordPage() {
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
            Verify with a 6-digit code sent to your account email using either
            your registered email or 10-digit mobile number.
          </p>
        </CardHeader>
        <CardContent>
          <ForgotPasswordForm />
        </CardContent>
      </Card>
    </main>
  );
}
