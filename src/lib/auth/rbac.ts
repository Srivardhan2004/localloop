import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import {
  type AppRole,
  type EmployeePermissions,
  getDashboardPathForRoles,
  hasRequiredRole,
} from "./roles";
import { isAuthorizedSuperAdminIdentity } from "./super-admin";

export interface BusinessSettingsSummary {
  currency: string;
  tax_enabled: boolean;
  loyalty_enabled: boolean;
  upi_id: string | null;
  upi_qr_image: string | null;
  enabled_modules: Record<string, boolean>;
}

export interface UserBusinessSummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  phone_e164: string;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  operating_hours: Record<string, { open: string; close: string; closed: boolean }>;
  branch_count: number;
  approval_status: "pending" | "approved" | "rejected" | "suspended";
  rejection_reason: string | null;
  pilot_mode: boolean;
  category_slug: string | null;
  category_name: string | null;
  settings: BusinessSettingsSummary | null;
}

export interface UserEmployeeAssignment {
  id: string;
  business_id: string;
  business_name: string;
  category_slug: string | null;
  category_name: string | null;
  business_approval_status: "pending" | "approved" | "rejected" | "suspended" | null;
  role_title: string;
  status: "invited" | "active" | "disabled";
  permissions: EmployeePermissions;
}

export interface CurrentUserContext {
  userId: string;
  email: string | null;
  fullName: string;
  phoneE164: string | null;
  roles: AppRole[];
  ownedBusinesses: UserBusinessSummary[];
  employeeAssignments: UserEmployeeAssignment[];
}

/**
 * Fetches the authenticated user's profile, assigned roles, owned businesses,
 * and active employee assignments directly from Supabase (respecting RLS).
 * Returns null when unauthenticated or when Supabase env is not configured.
 */
export async function getCurrentUserContext(): Promise<CurrentUserContext | null> {
  await connection();

  const { isConfigured } = getSupabasePublicEnv();
  if (!isConfigured) {
    return null;
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return null;
  }

  const [{ data: profile }, { data: roleRows }, ownedQuery, { data: empRows }] =
    await Promise.all([
      supabase
        .from("user_profiles")
        .select("full_name, email, phone_e164")
        .eq("id", user.id)
        .maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", user.id),
      supabase
        .from("businesses")
        .select(
          "id, name, slug, description, phone_e164, email, address, city, state, pincode, operating_hours, branch_count, approval_status, rejection_reason, pilot_mode, business_categories(slug, name), business_settings(currency, tax_enabled, loyalty_enabled, enabled_modules)"
        )
        .eq("owner_id", user.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("business_employees")
        .select(
          "id, business_id, role_title, status, permissions, businesses(name, approval_status, business_categories(slug, name))"
        )
        .eq("user_id", user.id),
    ]);

  // Fallback if 0002 migration (rejection_reason column) has not been applied yet
  let ownedRows = ownedQuery.data;
  if (ownedQuery.error) {
    const fallback = await supabase
      .from("businesses")
      .select(
        "id, name, slug, description, phone_e164, email, address, city, state, pincode, operating_hours, branch_count, approval_status, pilot_mode, business_categories(slug, name), business_settings(currency, tax_enabled, loyalty_enabled, enabled_modules)"
      )
      .eq("owner_id", user.id)
      .order("created_at", { ascending: true });
    ownedRows = fallback.data?.map((row) => ({ ...row, rejection_reason: null })) ?? null;
  }

  const resolvedEmail = profile?.email ?? user.email ?? null;
  const resolvedPhone =
    profile?.phone_e164 ??
    (typeof user.user_metadata?.phone_e164 === "string"
      ? user.user_metadata.phone_e164
      : null);

  const canHoldSuperAdmin = isAuthorizedSuperAdminIdentity(
    resolvedEmail,
    resolvedPhone
  );

  const roles = (roleRows ?? [])
    .map((row) => row.role as AppRole)
    .filter((r) => (r === "super_admin" ? canHoldSuperAdmin : true));

  const ownedBusinesses: UserBusinessSummary[] = (ownedRows ?? []).map((b) => {
    const category = Array.isArray(b.business_categories)
      ? b.business_categories[0]
      : b.business_categories;
    const settingsRow = Array.isArray(b.business_settings)
      ? b.business_settings[0]
      : b.business_settings;

    return {
      id: b.id,
      name: b.name,
      slug: b.slug,
      description: b.description ?? null,
      phone_e164: b.phone_e164,
      email: b.email ?? null,
      address: b.address ?? null,
      city: b.city ?? null,
      state: b.state ?? null,
      pincode: b.pincode ?? null,
      operating_hours:
        (b.operating_hours as Record<
          string,
          { open: string; close: string; closed: boolean }
        >) ?? {},
      branch_count: b.branch_count ?? 1,
      approval_status: b.approval_status,
      rejection_reason:
        "rejection_reason" in b ? (b.rejection_reason as string | null) : null,
      pilot_mode: b.pilot_mode,
      category_slug: category?.slug ?? null,
      category_name: category?.name ?? null,
      settings: settingsRow
        ? {
            currency: settingsRow.currency,
            tax_enabled: settingsRow.tax_enabled,
            loyalty_enabled: settingsRow.loyalty_enabled,
            upi_id:
              typeof (settingsRow.enabled_modules as Record<string, unknown>)
                ?.upi_id === "string"
                ? ((settingsRow.enabled_modules as Record<string, unknown>)
                    .upi_id as string)
                : null,
            upi_qr_image:
              typeof (settingsRow.enabled_modules as Record<string, unknown>)
                ?.upi_qr_image === "string"
                ? ((settingsRow.enabled_modules as Record<string, unknown>)
                    .upi_qr_image as string)
                : null,
            enabled_modules: Object.fromEntries(
              Object.entries(
                (settingsRow.enabled_modules as Record<string, unknown>) ?? {}
              ).filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean")
            ),
          }
        : null,
    };
  });

  const employeeAssignments: UserEmployeeAssignment[] = (empRows ?? []).map((e) => {
    const biz = Array.isArray(e.businesses) ? e.businesses[0] : e.businesses;
    const cat = biz?.business_categories
      ? Array.isArray(biz.business_categories)
        ? biz.business_categories[0]
        : biz.business_categories
      : null;

    return {
      id: e.id,
      business_id: e.business_id,
      business_name: biz?.name ?? "Assigned Business",
      category_slug: cat?.slug ?? null,
      category_name: cat?.name ?? null,
      business_approval_status: biz?.approval_status ?? null,
      role_title: e.role_title,
      status: e.status,
      permissions: e.permissions as EmployeePermissions,
    };
  });

  return {
    userId: user.id,
    email: resolvedEmail,
    fullName:
      profile?.full_name ??
      (user.user_metadata?.full_name as string | undefined) ??
      user.email?.split("@")[0] ??
      "User",
    phoneE164: resolvedPhone,
    roles,
    ownedBusinesses,
    employeeAssignments,
  };
}

/**
 * Authoritative Server Component guard for role-protected dashboards.
 * Redirects unauthenticated visitors to /login and unauthorized roles to /unauthorized.
 */
export async function requireRole(requiredRole: AppRole): Promise<CurrentUserContext> {
  const context = await getCurrentUserContext();

  if (!context) {
    redirect("/login");
  }

  if (!hasRequiredRole(context.roles, requiredRole)) {
    redirect(`/unauthorized?required=${requiredRole}`);
  }

  return context;
}

export { getDashboardPathForRoles };
