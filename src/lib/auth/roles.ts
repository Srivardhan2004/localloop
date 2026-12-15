export const APP_ROLES = [
  "super_admin",
  "business_owner",
  "business_employee",
  "customer",
] as const;

export type AppRole = (typeof APP_ROLES)[number];

export interface EmployeePermissions {
  can_bill: boolean;
  can_scan_qr: boolean;
  can_register_customers: boolean;
  can_manage_appointments: boolean;
  can_manage_inventory: boolean;
  can_view_cost_price: boolean;
  can_view_reports: boolean;
}

export const ROLE_DASHBOARD_PATHS: Record<AppRole, string> = {
  super_admin: "/admin",
  business_owner: "/vendor",
  business_employee: "/employee",
  customer: "/customer",
};

export const ROLE_LABELS: Record<AppRole, string> = {
  super_admin: "Super Admin",
  business_owner: "Business Owner (Vendor)",
  business_employee: "Business Employee",
  customer: "Customer",
};

/** Protected route prefixes and the exact role required for each. */
export const PROTECTED_ROUTE_ROLES: ReadonlyArray<{
  prefix: string;
  role: AppRole;
}> = [
  { prefix: "/admin", role: "super_admin" },
  { prefix: "/vendor", role: "business_owner" },
  { prefix: "/employee", role: "business_employee" },
  { prefix: "/customer", role: "customer" },
];

/** Priority order when choosing a user's default landing dashboard. */
const ROLE_PRIORITY: AppRole[] = [
  "super_admin",
  "business_owner",
  "business_employee",
  "customer",
];

export function getPrimaryRole(roles: readonly AppRole[]): AppRole | null {
  for (const candidate of ROLE_PRIORITY) {
    if (roles.includes(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function getDashboardPathForRoles(roles: readonly AppRole[]): string {
  const primary = getPrimaryRole(roles);
  return primary ? ROLE_DASHBOARD_PATHS[primary] : "/unauthorized";
}

export function getRequiredRoleForPath(pathname: string): AppRole | null {
  for (const entry of PROTECTED_ROUTE_ROLES) {
    if (pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`)) {
      return entry.role;
    }
  }
  return null;
}

export function hasRequiredRole(
  userRoles: readonly AppRole[],
  requiredRole: AppRole
): boolean {
  return userRoles.includes(requiredRole);
}
