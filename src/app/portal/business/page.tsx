import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Store } from "lucide-react";
import { BusinessPortalSelector } from "@/components/portal/business-portal-selector";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { isAuthorizedSuperAdminIdentity } from "@/lib/auth/super-admin";
import { isMembershipActive } from "@/lib/billing/subscriptions";
import { createAdminClient } from "@/lib/supabase/admin";

export const instant = false;

export default async function BusinessPortalPage() {
  const user = await getCurrentUserContext();
  if (!user) {
    redirect("/login");
  }

  const isSuperAdmin = isAuthorizedSuperAdminIdentity(user.email, user.phoneE164);
  const ownedBusiness = !isSuperAdmin ? user.ownedBusinesses[0] ?? null : null;
  const admin = createAdminClient();

  const [catRes, subRes] = await Promise.all([
    admin
      .from("business_categories")
      .select("id, slug, name")
      .eq("is_active", true)
      .order("name", { ascending: true }),
    ownedBusiness
      ? admin
          .from("subscriptions")
          .select("status, ends_at")
          .eq("business_id", ownedBusiness.id)
          .order("created_at", { ascending: false })
          .limit(10)
      : Promise.resolve({ data: [] }),
  ]);

  const subs = subRes.data ?? [];
  const hasActiveMembership = isSuperAdmin || isMembershipActive(subs);
  const isPendingMembership = subs.some((s) => s.status === "pending");

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-4xl flex-col justify-center px-4 py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Store className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold">Business Portal</h1>
            <p className="text-xs text-slate-500">
              Choose Business Owner or Business Staff
            </p>
          </div>
        </div>
        <Link
          href="/portal"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Portal Hub
        </Link>
      </div>

      <BusinessPortalSelector
        isSuperAdmin={isSuperAdmin}
        hasBusiness={Boolean(ownedBusiness)}
        businessName={ownedBusiness?.name ?? null}
        hasActiveMembership={hasActiveMembership}
        isPendingMembership={isPendingMembership}
        defaultMobile={(user.phoneE164 ?? "").replace(/^\+91/, "")}
        categories={catRes.data ?? []}
      />
    </main>
  );
}
