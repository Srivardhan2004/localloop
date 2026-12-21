import { AdminSimOtpPanel } from "@/components/admin/admin-sim-otp-panel";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { SUPER_ADMIN_NAV } from "@/lib/admin/nav";
import { requireRole } from "@/lib/auth/rbac";
import {
  getPhoneSimGatewayConfig,
  getWhatsAppOtpGatewayConfig,
  listAutomatedOtpLogs,
} from "@/lib/messaging/phone-sim-otp";

export const instant = false;

export default async function SuperAdminOtpLogsPage() {
  const user = await requireRole("super_admin");

  const [simGateway, whatsappGateway, otpLogs] = await Promise.all([
    Promise.resolve(getPhoneSimGatewayConfig()),
    Promise.resolve(getWhatsAppOtpGatewayConfig()),
    listAutomatedOtpLogs(),
  ]);

  return (
    <DashboardShell
      role="super_admin"
      userName={user.fullName}
      userEmail={user.email}
      portalLabel="Super Admin Console"
      title="OTP, SMS & WhatsApp Messaging Dashboard"
      subtitle="Live gateway health, last 3 OTP & login dispatches, search, and +20 history pagination"
      navItems={SUPER_ADMIN_NAV}
    >
      <AdminSimOtpPanel
        initialGateway={simGateway}
        initialWhatsappGateway={whatsappGateway}
        initialLogs={otpLogs}
      />
    </DashboardShell>
  );
}
