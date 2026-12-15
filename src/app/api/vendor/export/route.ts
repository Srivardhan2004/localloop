import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "business_owner")) {
    return NextResponse.json(
      { error: "Only the business owner can export full business backups." },
      { status: 403 }
    );
  }

  const business = ctx.ownedBusinesses[0];
  if (!business) {
    return NextResponse.json({ error: "Business not found." }, { status: 404 });
  }

  const admin = createAdminClient();
  const bid = business.id;

  const [
    branchesRes,
    productsRes,
    batchesRes,
    suppliersRes,
    purchasesRes,
    expensesRes,
    salesRes,
    customersRes,
    loyaltyRes,
    couponsRes,
  ] = await Promise.all([
    admin.from("business_branches").select("*").eq("business_id", bid),
    admin.from("products").select("*").eq("business_id", bid),
    admin.from("product_batches").select("*").eq("business_id", bid),
    admin.from("suppliers").select("*").eq("business_id", bid),
    admin.from("purchases").select("*").eq("business_id", bid),
    admin.from("expenses").select("*").eq("business_id", bid),
    admin.from("sales").select("*").eq("business_id", bid),
    admin.from("customer_business_links").select("*").eq("business_id", bid),
    admin.from("loyalty_programs").select("*").eq("business_id", bid),
    admin.from("coupons").select("*").eq("business_id", bid),
  ]);

  const exportPayload = {
    exportedAt: new Date().toISOString(),
    business: {
      id: business.id,
      name: business.name,
      slug: business.slug,
      city: business.city,
      category: business.category_name,
    },
    branches: branchesRes.data ?? [],
    products: productsRes.data ?? [],
    productBatches: batchesRes.data ?? [],
    suppliers: suppliersRes.data ?? [],
    purchases: purchasesRes.data ?? [],
    expenses: expensesRes.data ?? [],
    sales: salesRes.data ?? [],
    customers: customersRes.data ?? [],
    loyaltyPrograms: loyaltyRes.data ?? [],
    coupons: couponsRes.data ?? [],
  };

  await admin.from("audit_logs").insert({
    actor_user_id: ctx.userId,
    business_id: bid,
    action: "business.data_exported",
    entity_type: "business",
    entity_id: bid,
    metadata: { format: "json" },
  });

  const dateTag = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(exportPayload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="localloop-${business.slug}-backup-${dateTag}.json"`,
    },
  });
}
