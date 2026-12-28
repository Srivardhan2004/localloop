import type { NavItem } from "@/components/layout/dashboard-shell";

export const SUPER_ADMIN_NAV: NavItem[] = [
  { label: "Approvals & Businesses", href: "/admin" },
  { label: "Custom Client Desk", href: "/admin/custom-desk" },
  { label: "AI Admin Guide", href: "/admin/assistant" },
  { label: "OTP & Messaging", href: "/admin/otp-logs" },
  { label: "Platform Analytics", href: "/admin/analytics" },
  { label: "Customer Monitoring", href: "/admin/customers" },
  { label: "Subscriptions & Plans", href: "/admin/subscriptions" },
  { label: "Support & Audit Logs", href: "/admin/support" },
];
