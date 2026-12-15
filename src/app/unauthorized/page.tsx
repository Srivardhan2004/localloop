import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getCurrentUserContext, getDashboardPathForRoles } from "@/lib/auth/rbac";
import { ROLE_LABELS, type AppRole } from "@/lib/auth/roles";

export const instant = false;

export default async function UnauthorizedPage({
  searchParams,
}: {
  searchParams: Promise<{ required?: string }>;
}) {
  const user = await getCurrentUserContext();
  const params = await searchParams;
  const requiredRole = params.required as AppRole | undefined;
  const homePath = user ? getDashboardPathForRoles(user.roles) : "/login";

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-md text-center">
        <CardContent className="space-y-4 pt-8 pb-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-300">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-semibold">Access Restricted</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {requiredRole && ROLE_LABELS[requiredRole]
              ? `This area requires the ${ROLE_LABELS[requiredRole]} role.`
              : "Your account does not have permission to view this dashboard."}
          </p>
          {user && (
            <p className="text-xs text-slate-500">
              Signed in as <span className="font-medium">{user.email}</span> (
              {user.roles.map((r) => ROLE_LABELS[r]).join(", ") || "No role assigned"})
            </p>
          )}
          <div className="flex justify-center gap-3 pt-2">
            <Link href={homePath}>
              <Button>Go to my dashboard</Button>
            </Link>
            <Link href="/">
              <Button variant="outline">Home</Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
