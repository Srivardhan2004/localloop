import Link from "next/link";
import { Lock } from "lucide-react";
import { GymPanel } from "@/components/gym/gym-panel";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/rbac";
import { getPermittedEmployeeTiles } from "@/lib/business/categories";

export const instant = false;

export default async function EmployeeGymPage() {
  const user = await requireRole("business_employee");
  const emp = user.employeeAssignments.find((a) => a.status === "active") ?? null;

  const permittedTiles = emp
    ? getPermittedEmployeeTiles(emp.permissions, emp.category_slug)
    : [];

  const navItems = [
    { label: "Overview", href: "/employee" },
    ...permittedTiles.map((t) => ({
      label: t.title,
      href: t.href ?? "/employee",
      phaseNote: t.phaseNote,
    })),
  ];

  if (!emp || !emp.permissions?.can_manage_appointments) {
    return (
      <DashboardShell
        role="business_employee"
        userName={user.fullName}
        userEmail={user.email}
        portalLabel="Staff Portal"
        title="Gym Console Restricted"
        subtitle="Permission check"
        navItems={navItems}
      >
        <Card>
          <CardContent className="flex items-center justify-between gap-4 pt-6 pb-6 text-sm">
            <div className="flex items-center gap-2.5">
              <Lock className="h-5 w-5 text-rose-600" />
              <span>
                You do not have the <code>can_manage_appointments</code>{" "}
                permission enabled for this business.
              </span>
            </div>
            <Link href="/employee">
              <Button variant="outline" size="sm">
                Back to overview
              </Button>
            </Link>
          </CardContent>
        </Card>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell
      role="business_employee"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={emp.business_name ?? "Gym Staff"}
      title={`${emp.business_name} · Gym Check-In & Member Desk`}
      subtitle="Record daily attendance check-ins and assist member renewals"
      navItems={navItems}
    >
      <GymPanel isOwner={false} />
    </DashboardShell>
  );
}
