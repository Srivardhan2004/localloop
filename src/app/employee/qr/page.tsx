import Link from "next/link";
import { Lock } from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { QrScannerPanel } from "@/components/loyalty/qr-scanner-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/rbac";
import { getPermittedEmployeeTiles } from "@/lib/business/categories";

export const instant = false;

export default async function EmployeeQrPage() {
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
    !assignment.permissions?.can_scan_qr
  ) {
    return (
      <DashboardShell
        role="business_employee"
        userName={user.fullName}
        userEmail={user.email}
        portalLabel="Staff Portal"
        title="QR Scanner Restricted"
        subtitle="Permission check"
        navItems={navItems}
      >
        <Card>
          <CardContent className="flex items-center justify-between gap-4 pt-6 pb-6 text-sm">
            <div className="flex items-center gap-2.5">
              <Lock className="h-5 w-5 text-rose-600" />
              <span>
                You do not have the <code>can_scan_qr</code> permission enabled
                for this business.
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
      portalLabel={assignment.category_name ?? "Staff Portal"}
      title={`${assignment.business_name} · Loyalty QR Scanner`}
      subtitle="Verify signed customer QR codes, credit visits, and redeem unlocked rewards"
      navItems={navItems}
    >
      <QrScannerPanel />
    </DashboardShell>
  );
}
