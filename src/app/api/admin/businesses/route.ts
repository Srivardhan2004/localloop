import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "super_admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const statusFilter = searchParams.get("status")?.trim();
  const categoryFilter = searchParams.get("category")?.trim();
  const queryText = searchParams.get("q")?.trim().toLowerCase();

  const admin = createAdminClient();
  let query = admin
    .from("businesses")
    .select(
      "id, name, slug, city, phone_e164, email, branch_count, approval_status, pilot_mode, created_at, business_categories(slug, name), user_profiles!businesses_owner_id_fkey(full_name, email, phone_e164)"
    )
    .order("created_at", { ascending: false });

  if (
    statusFilter &&
    ["pending", "approved", "rejected", "suspended"].includes(statusFilter)
  ) {
    query = query.eq("approval_status", statusFilter);
  }

  const { data: rows, error } = await query;
  if (error) {
    return NextResponse.json(
      { error: error.message || "Failed to load businesses." },
      { status: 500 }
    );
  }

  const businesses = (rows ?? [])
    .map((b) => {
      const cat = Array.isArray(b.business_categories)
        ? b.business_categories[0]
        : b.business_categories;
      const owner = Array.isArray(b.user_profiles)
        ? b.user_profiles[0]
        : b.user_profiles;

      return {
        id: b.id,
        name: b.name,
        slug: b.slug,
        city: b.city,
        phone_e164: b.phone_e164,
        email: b.email,
        branch_count: b.branch_count,
        approval_status: b.approval_status,
        pilot_mode: b.pilot_mode,
        created_at: b.created_at,
        category_slug: cat?.slug ?? null,
        category_name: cat?.name ?? "Uncategorized",
        owner_name: owner?.full_name ?? "Owner",
        owner_email: owner?.email ?? null,
      };
    })
    .filter((item) => {
      if (categoryFilter && categoryFilter !== "all" && item.category_slug !== categoryFilter) {
        return false;
      }
      if (
        queryText &&
        !item.name.toLowerCase().includes(queryText) &&
        !(item.city ?? "").toLowerCase().includes(queryText) &&
        !item.owner_name.toLowerCase().includes(queryText)
      ) {
        return false;
      }
      return true;
    });

  return NextResponse.json({ businesses });
}
