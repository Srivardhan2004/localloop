import { cache } from "react";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { ACTIVE_BUSINESS_COOKIE } from "@/lib/billing/owner-quota";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getSupabasePublicEnv, getSupabaseServiceRoleEnv } from "@/lib/supabase/env";
import {
  type AppRole,
  type EmployeePermissions,
  getDashboardPathForRoles,
  hasRequiredRole,
} from "./roles";
import {
  EXCLUSIVE_SUPER_ADMIN_NAME,
  isAuthorizedSuperAdminIdentity,
} from "./super-admin";

export interface BusinessSettingsSummary {
  currency: string;
  tax_enabled: boolean;
  loyalty_enabled: boolean;
  upi_id: string | null;
  upi_qr_image: string | null;
  custom_receipt_note: string | null;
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
  slotIndex?: number;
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
export const getCurrentUserContext = cache(
  async (): Promise<CurrentUserContext | null> => {
  await connection();

  const { isConfigured } = getSupabasePublicEnv();
  if (!isConfigured) {
    return null;
  }

  const supabase = await createClient();
  const cookieStore = await cookies();
  const requestedActiveBusinessId =
    cookieStore.get(ACTIVE_BUSINESS_COOKIE)?.value?.trim() ?? null;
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

  const roleSet = new Set<AppRole>(
    (roleRows ?? [])
      .map((row) => row.role as AppRole)
      .filter((r) => (r === "super_admin" ? canHoldSuperAdmin : true))
  );

  // Any authenticated user can access the Customer portal from /portal
  roleSet.add("customer");

  // Exclusive Super Admin gets direct access to all dashboards:
  // Super Admin (/admin), Business Owner (/vendor), Staff (/employee), and Customer (/customer)
  if (canHoldSuperAdmin) {
    roleSet.add("super_admin");
    roleSet.add("business_owner");
    roleSet.add("business_employee");
  }

  const roles = Array.from(roleSet);

  const ownedBusinesses: UserBusinessSummary[] = (ownedRows ?? []).map((b, idx) => {
    const category = Array.isArray(b.business_categories)
      ? b.business_categories[0]
      : b.business_categories;
    const settingsRow = Array.isArray(b.business_settings)
      ? b.business_settings[0]
      : b.business_settings;

    return {
      id: b.id,
      slotIndex: idx + 1,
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
            custom_receipt_note:
              typeof (settingsRow.enabled_modules as Record<string, unknown>)
                ?.custom_receipt_note === "string"
                ? ((settingsRow.enabled_modules as Record<string, unknown>)
                    .custom_receipt_note as string)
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

  // For Super Admin previewing /vendor or /employee without owning/joining a store directly,
  // load platform businesses with full permissions so every dashboard opens cleanly.
  if (
    canHoldSuperAdmin &&
    (ownedBusinesses.length === 0 || employeeAssignments.length === 0) &&
    getSupabaseServiceRoleEnv().isConfigured
  ) {
    try {
      const admin = createAdminClient();
      const { data: previewBizList } = await admin
        .from("businesses")
        .select(
          "id, name, slug, description, phone_e164, email, address, city, state, pincode, operating_hours, branch_count, approval_status, pilot_mode, business_categories(slug, name), business_settings(currency, tax_enabled, loyalty_enabled, enabled_modules)"
        )
        .order("created_at", { ascending: true })
        .limit(10);

      const previewBizRows = previewBizList ?? [];
      if (ownedBusinesses.length === 0) {
        previewBizRows.forEach((previewBiz, idx) => {
          const cat = Array.isArray(previewBiz.business_categories)
            ? previewBiz.business_categories[0]
            : previewBiz.business_categories;
          const sRow = Array.isArray(previewBiz.business_settings)
            ? previewBiz.business_settings[0]
            : previewBiz.business_settings;

          ownedBusinesses.push({
            id: previewBiz.id,
            slotIndex: idx + 1,
            name: previewBiz.name,
            slug: previewBiz.slug,
            description: previewBiz.description ?? null,
            phone_e164: previewBiz.phone_e164,
            email: previewBiz.email ?? null,
            address: previewBiz.address ?? null,
            city: previewBiz.city ?? null,
            state: previewBiz.state ?? null,
            pincode: previewBiz.pincode ?? null,
            operating_hours:
              (previewBiz.operating_hours as Record<
                string,
                { open: string; close: string; closed: boolean }
              >) ?? {},
            branch_count: previewBiz.branch_count ?? 1,
            approval_status: previewBiz.approval_status,
            rejection_reason: null,
            pilot_mode: previewBiz.pilot_mode,
            category_slug: cat?.slug ?? null,
            category_name: cat?.name ?? null,
            settings: sRow
              ? {
                  currency: sRow.currency,
                  tax_enabled: sRow.tax_enabled,
                  loyalty_enabled: sRow.loyalty_enabled,
                  upi_id:
                    typeof (sRow.enabled_modules as Record<string, unknown>)
                      ?.upi_id === "string"
                      ? ((sRow.enabled_modules as Record<string, unknown>)
                          .upi_id as string)
                      : null,
                  upi_qr_image:
                    typeof (sRow.enabled_modules as Record<string, unknown>)
                      ?.upi_qr_image === "string"
                      ? ((sRow.enabled_modules as Record<string, unknown>)
                          .upi_qr_image as string)
                      : null,
                  custom_receipt_note:
                    typeof (sRow.enabled_modules as Record<string, unknown>)
                      ?.custom_receipt_note === "string"
                      ? ((sRow.enabled_modules as Record<string, unknown>)
                          .custom_receipt_note as string)
                      : null,
                  enabled_modules: Object.fromEntries(
                    Object.entries(
                      (sRow.enabled_modules as Record<string, unknown>) ?? {}
                    ).filter(
                      (entry): entry is [string, boolean] =>
                        typeof entry[1] === "boolean"
                    )
                  ),
                }
              : null,
          });
        });
      }

      const firstPreviewBiz = previewBizRows[0];
      if (firstPreviewBiz && employeeAssignments.length === 0) {
        const cat = Array.isArray(firstPreviewBiz.business_categories)
          ? firstPreviewBiz.business_categories[0]
          : firstPreviewBiz.business_categories;
        employeeAssignments.push({
          id: `superadmin-${firstPreviewBiz.id}`,
          business_id: firstPreviewBiz.id,
          business_name: firstPreviewBiz.name,
          category_slug: cat?.slug ?? null,
          category_name: cat?.name ?? null,
          business_approval_status: firstPreviewBiz.approval_status,
          role_title: "Super Admin Direct Staff Access",
          status: "active",
          permissions: {
            can_bill: true,
            can_scan_qr: true,
            can_register_customers: true,
            can_manage_appointments: true,
            can_manage_inventory: true,
            can_view_cost_price: true,
            can_view_reports: true,
          },
        });
      }
    } catch {
      // Non-blocking fallback
    }
  }

  // Promote user's selected active business (via cookie) to index 0 so all vendor pages & APIs target it.
  if (requestedActiveBusinessId && ownedBusinesses.length > 1) {
    const selectedIdx = ownedBusinesses.findIndex(
      (b) => b.id === requestedActiveBusinessId
    );
    if (selectedIdx > 0) {
      const [selectedBiz] = ownedBusinesses.splice(selectedIdx, 1);
      ownedBusinesses.unshift(selectedBiz);
    }
  }

  return {
    userId: user.id,
    email: resolvedEmail,
    fullName: canHoldSuperAdmin
      ? profile?.full_name ?? EXCLUSIVE_SUPER_ADMIN_NAME
      : profile?.full_name ??
        (user.user_metadata?.full_name as string | undefined) ??
        user.email?.split("@")[0] ??
        "User",
    phoneE164: resolvedPhone,
    roles,
    ownedBusinesses,
    employeeAssignments,
  };
});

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

/**
 * Returns true when an API route or server page is invoked from /employee/*
 * (or when the user has no owned business), ensuring Super Admin and dual-role
 * owners resolve to their active employee assignment instead of colliding with /vendor.
 */
export async function preferEmployeePortalActor(
  ctx: CurrentUserContext
): Promise<boolean> {
  const hasEmployee = ctx.employeeAssignments.some((a) => a.status === "active");
  if (!hasEmployee) return false;
  const hasOwnerBiz =
    hasRequiredRole(ctx.roles, "business_owner") &&
    ctx.ownedBusinesses.length > 0;
  if (!hasOwnerBiz) return true;

  try {
    const hdrs = await headers();
    const currentPath = hdrs.get("x-current-path") ?? "";
    if (currentPath.startsWith("/employee")) return true;
    const referer = hdrs.get("referer") ?? "";
    if (referer) {
      const refPath = new URL(referer).pathname;
      if (refPath.startsWith("/employee")) return true;
    }
  } catch {
    // Running outside Next.js request context (e.g., unit tests)
  }

  return false;
}

export { getDashboardPathForRoles };
