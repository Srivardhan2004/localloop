import Link from "next/link";
import { Lock } from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { InventoryPanel } from "@/components/inventory/inventory-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/rbac";
import { getPermittedEmployeeTiles } from "@/lib/business/categories";
import {
  fetchBusinessInventorySnapshot,
  getInventoryActorContext,
} from "@/lib/inventory/access";

export const instant = false;

export default async function EmployeeInventoryPage() {
  const user = await requireRole("business_employee");
  const assignment = user.employeeAssignments[0] ?? null;

  const permittedTiles = assignment
    ? getPermittedEmployeeTiles(assignment.permissions, assignment.category_slug)
    : [];

  const navItems = [
    { label: "Overview", href: "/employee" },
    ...permittedTiles.map((t) => ({
      label: t.title,
      href: t.href ?? "/employee",
      phaseNote: t.phaseNote,
    })),
  ];

  if (
    !assignment ||
    assignment.status !== "active" ||
    !assignment.permissions?.can_manage_inventory
  ) {
    return (
      <DashboardShell
        role="business_employee"
        userName={user.fullName}
        userEmail={user.email}
        portalLabel="Staff Portal"
        title="Inventory Access Restricted"
        subtitle="Permission check"
        navItems={navItems}
      >
        <Card>
          <CardContent className="flex items-center justify-between gap-4 pt-6 pb-6 text-sm">
            <div className="flex items-center gap-2.5">
              <Lock className="h-5 w-5 text-rose-600" />
              <span>
                You do not have the <code>can_manage_inventory</code> permission
                enabled for this business.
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

  const access = await getInventoryActorContext();
  if (!access.ok) return null;

  const snapshot = await fetchBusinessInventorySnapshot(access.actor);

  return (
    <DashboardShell
      role="business_employee"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={assignment.category_name ?? "Staff Portal"}
      title={`${assignment.business_name} · Staff Inventory`}
      subtitle="Update stock counts and inspect batches (cost visibility follows owner permissions)"
      navItems={navItems}
    >
      <InventoryPanel
        initialSnapshot={snapshot}
        expiryPageHref="/employee/inventory"
      />
    </DashboardShell>
  );
}
