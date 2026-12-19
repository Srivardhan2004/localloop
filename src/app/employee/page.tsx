import Link from "next/link";
import { Lock, ShieldCheck } from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/rbac";
import { getPermittedEmployeeTiles } from "@/lib/business/categories";

export const instant = false;

export default async function EmployeeDashboardPage() {
  const user = await requireRole("business_employee");
  const assignment = user.employeeAssignments[0] ?? null;

  const isPending = assignment?.status === "invited";
  const isDisabled = assignment?.status === "disabled";
  const permittedTiles =
    assignment && assignment.status === "active"
      ? getPermittedEmployeeTiles(
          assignment.permissions,
          assignment.category_slug
        )
      : [];

  return (
    <DashboardShell
      role="business_employee"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={assignment?.category_name ?? "Staff Portal"}
      title={assignment ? `${assignment.business_name} · Staff` : "Employee Portal"}
      subtitle={
        assignment
          ? `${assignment.role_title} · ${assignment.category_name ?? "Local Business"}`
          : "Permission-scoped operational workspace for staff"
      }
      navItems={[
        { label: "Overview", href: "/employee" },
        ...permittedTiles.map((tile) => ({
          label: tile.title,
          href: tile.href ?? "/employee",
          phaseNote: tile.phaseNote,
        })),
      ]}
    >
      {!assignment ? (
        <Card>
          <CardContent className="space-y-3 pt-6 pb-6 text-sm text-slate-600">
            <p>
              No business assignment found. Go to Business Portal → Business
              Staff and enter your owner&apos;s Business ID, mobile number, and
              password.
            </p>
            <Link href="/portal/business">
              <Button size="sm">Open Business Staff Portal</Button>
            </Link>
          </CardContent>
        </Card>
      ) : isPending ? (
        <Card className="border-amber-200 bg-amber-50/50 dark:border-amber-900 dark:bg-amber-950/20">
          <CardContent className="flex items-start gap-3 pt-6 pb-6 text-sm">
            <Lock className="mt-0.5 h-5 w-5 text-amber-600" />
            <div>
              <p className="font-semibold text-amber-800 dark:text-amber-200">
                Waiting for Business Owner Approval
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                Your staff request for <strong>{assignment.business_name}</strong>{" "}
                is pending. Once the Business Owner approves you from their Staff
                Management dashboard, this page will open directly.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : isDisabled ? (
        <Card className="border-rose-200 bg-rose-50/40 dark:border-rose-900 dark:bg-rose-950/20">
          <CardContent className="flex items-start gap-3 pt-6 pb-6 text-sm">
            <Lock className="mt-0.5 h-5 w-5 text-rose-600" />
            <div>
              <p className="font-semibold text-rose-700 dark:text-rose-300">
                Error: You Are No Longer a Member of Business Staff
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                Your staff access for {assignment.business_name} has been
                disabled or removed by the Business Owner.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-indigo-600" />
                  <h2 className="font-semibold">
                    Role: {assignment.role_title}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="info">
                    {assignment.category_name ?? "Business"}
                  </Badge>
                  <Badge variant="success">{assignment.status}</Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="text-sm text-slate-600 dark:text-slate-300">
              You see only the workflows permitted by your business owner.
              Sensitive cost prices and owner-only financial controls stay
              restricted unless explicitly granted.
            </CardContent>
          </Card>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {permittedTiles.length === 0 ? (
              <Card className="sm:col-span-2 lg:col-span-3">
                <CardContent className="pt-6 pb-6 text-sm text-slate-500">
                  No operational permissions are enabled for your account yet.
                  Ask your business owner to enable permissions under Staff &
                  Permissions.
                </CardContent>
              </Card>
            ) : (
              permittedTiles.map((tile) => (
                <Card key={tile.key}>
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold text-sm">{tile.title}</h3>
                      <Badge variant={tile.href ? "success" : "default"}>
                        {tile.href ? "Ready" : tile.phaseNote}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs text-slate-500 dark:text-slate-400">
                    <p>{tile.description}</p>
                    {tile.href && (
                      <Link href={tile.href}>
                        <Button size="sm" variant="outline">
                          Open
                        </Button>
                      </Link>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
