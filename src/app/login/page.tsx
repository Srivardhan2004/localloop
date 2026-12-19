import Link from "next/link";
import { redirect } from "next/navigation";
import { Store } from "lucide-react";
import { LoginForm } from "@/components/auth/login-form";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { getCurrentUserContext, getDashboardPathForRoles } from "@/lib/auth/rbac";

export const instant = false;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reset?: string }>;
}) {
  const user = await getCurrentUserContext();
  if (user) {
    redirect(getDashboardPathForRoles(user.roles));
  }

  const params = await searchParams;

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
            Local Business & Loyalty Platform
          </p>
        </div>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <h1 className="text-xl font-semibold">Sign in to your account</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Use your email address or 10-digit mobile number.
          </p>
        </CardHeader>
        <CardContent>
          <LoginForm
            nextPath={params.next ?? null}
            resetSuccess={params.reset === "1"}
          />
        </CardContent>
      </Card>
    </main>
  );
}
