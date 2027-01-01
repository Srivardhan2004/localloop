import {
  getCurrentUserContext,
  preferEmployeePortalActor,
} from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";

export interface CrmActorContext {
  userId: string;
  businessId: string;
  businessName: string;
  categorySlug: string | null;
  isOwner: boolean;
  canRegisterCustomers: boolean;
  canBill: boolean;
}

export async function getCrmActorContext(): Promise<
  | { ok: true; actor: CrmActorContext }
  | { ok: false; status: 401 | 403 | 404; error: string }
> {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const useEmployeeCtx = await preferEmployeePortalActor(ctx);

  if (!useEmployeeCtx && hasRequiredRole(ctx.roles, "business_owner")) {
    const biz = ctx.ownedBusinesses[0];
    if (!biz) {
      return { ok: false, status: 404, error: "Business not found." };
    }
    return {
      ok: true,
      actor: {
        userId: ctx.userId,
        businessId: biz.id,
        businessName: biz.name,
        categorySlug: biz.category_slug,
        isOwner: true,
        canRegisterCustomers: true,
        canBill: true,
      },
    };
  }

  if (hasRequiredRole(ctx.roles, "business_employee")) {
    const emp = ctx.employeeAssignments.find((a) => a.status === "active");
    if (!emp) {
      return {
        ok: false,
        status: 403,
        error: "No active business staff assignment found.",
      };
    }

    return {
      ok: true,
      actor: {
        userId: ctx.userId,
        businessId: emp.business_id,
        businessName: emp.business_name,
        categorySlug: emp.category_slug,
        isOwner: false,
        canRegisterCustomers: Boolean(emp.permissions?.can_register_customers),
        canBill: Boolean(emp.permissions?.can_bill),
      },
    };
  }

  return { ok: false, status: 403, error: "Forbidden" };
}
