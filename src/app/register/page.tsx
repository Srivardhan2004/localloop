import Link from "next/link";
import { redirect } from "next/navigation";
import { Store } from "lucide-react";
import { RegisterForm } from "@/components/auth/register-form";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { getMsg91Status } from "@/lib/messaging/msg91-helpers";

export const instant = false;

export default async function RegisterPage() {
  const user = await getCurrentUserContext();
  if (user) {
    redirect("/portal");
  }

  const { smsOtpConfigured } = getMsg91Status();

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="mb-6 flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
          <Store className="h-5 w-5" />
        </div>
        <div>
          <Link href="/" className="text-xl font-bold tracking-tight">
            LocalLoop
          </Link>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Local Business &amp; Loyalty Platform
          </p>
        </div>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <h1 className="text-xl font-semibold">Create your LocalLoop account</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Verify with mobile SMS or email OTP, then choose Business (Owner or
            Staff) or Customer after signing up.
          </p>
        </CardHeader>
        <CardContent>
          <RegisterForm smsOtpConfigured={smsOtpConfigured} />
        </CardContent>
      </Card>
    </main>
  );
}
