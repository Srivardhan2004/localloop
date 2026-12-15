import Link from "next/link";
import { redirect } from "next/navigation";
import { Store } from "lucide-react";
import { RegisterForm } from "@/components/auth/register-form";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { getCurrentUserContext, getDashboardPathForRoles } from "@/lib/auth/rbac";

export const instant = false;

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const user = await getCurrentUserContext();
  if (user) {
    redirect(getDashboardPathForRoles(user.roles));
  }

  const params = await searchParams;
  const defaultType =
    params.type === "customer" ? "customer" : "business_owner";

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
            One platform for local businesses & loyal customers
          </p>
        </div>
      </div>

      <Card className="w-full max-w-2xl">
        <CardHeader>
          <h1 className="text-xl font-semibold">Create your LocalLoop account</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Choose whether you are registering a local business or joining as a
            customer.
          </p>
        </CardHeader>
        <CardContent>
          <RegisterForm defaultType={defaultType} />
        </CardContent>
      </Card>
    </main>
  );
}
