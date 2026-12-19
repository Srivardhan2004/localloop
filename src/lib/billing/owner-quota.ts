import { createAdminClient } from "@/lib/supabase/admin";
import {
  resolveOwnerPlanQuotas,
  type OwnerPlanQuotaSummary,
} from "@/lib/billing/subscriptions";

export const ACTIVE_BUSINESS_COOKIE = "localloop_active_business_id";

export interface OwnerQuotaContext {
  quota: OwnerPlanQuotaSummary;
  ownedBusinessIds: string[];
  subscriptions: Array<{
    id: string;
    business_id: string;
    plan_code: string;
    plan_name: string;
    status: string;
    ends_at: string | null;
    created_at: string;
  }>;
}

/**
 * Computes an owner's active membership tier, business count (1 / 3 / 5-10),
 * and aggregate staff count (3 / 10 / 20-30) across all of their businesses.
 */
export async function getOwnerQuotaContext(
  ownerId: string,
  isSuperAdmin = false
): Promise<OwnerQuotaContext> {
  const admin = createAdminClient();

  const { data: bizRows } = await admin
    .from("businesses")
    .select("id")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: true });

  const ownedBusinessIds = (bizRows ?? []).map((b) => b.id);

  if (ownedBusinessIds.length === 0) {
    return {
      quota: resolveOwnerPlanQuotas({
        subscriptions: [],
        businessCount: 0,
        totalStaffCount: 0,
        isSuperAdmin,
      }),
      ownedBusinessIds: [],
      subscriptions: [],
    };
  }

  const [{ data: subRows }, { count: staffCount }] = await Promise.all([
    admin
      .from("subscriptions")
      .select("id, business_id, plan_code, plan_name, status, ends_at, created_at")
      .in("business_id", ownedBusinessIds)
      .order("created_at", { ascending: false })
      .limit(50),
    admin
      .from("business_employees")
      .select("id", { count: "exact", head: true })
      .in("business_id", ownedBusinessIds)
      .in("status", ["active", "invited"]),
  ]);

  const subscriptions = (subRows ?? []).map((s) => ({
    id: s.id,
    business_id: s.business_id,
    plan_code: s.plan_code ?? "starter",
    plan_name: s.plan_name ?? "Basic",
    status: s.status,
    ends_at: s.ends_at,
    created_at: s.created_at,
  }));

  const quota = resolveOwnerPlanQuotas({
    subscriptions,
    businessCount: ownedBusinessIds.length,
    totalStaffCount: staffCount ?? 0,
    isSuperAdmin,
  });

  return {
    quota,
    ownedBusinessIds,
    subscriptions,
  };
}
