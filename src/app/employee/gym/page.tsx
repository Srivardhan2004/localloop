import { GymPanel } from "@/components/gym/gym-panel";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireRole } from "@/lib/auth/rbac";

export const instant = false;

export default async function EmployeeGymPage() {
  const user = await requireRole("business_employee");
  const emp = user.employeeAssignments.find((a) => a.status === "active");

  return (
    <DashboardShell
      role="business_employee"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel={emp?.business_name ?? "Gym Staff"}
      title="Gym Check-In & Member Desk"
      subtitle="Record daily attendance check-ins and assist member renewals"
      navItems={[
        { label: "My Workspace", href: "/employee" },
        { label: "Members & Check-In", href: "/employee/gym" },
        { label: "Scan Loyalty QR", href: "/employee/qr" },
      ]}
    >
      <GymPanel isOwner={false} />
    </DashboardShell>
  );
}
