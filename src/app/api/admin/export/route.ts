import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { buildXlsxWorkbook, type XlsxSheetInput } from "@/lib/export/xlsx";
import { createAdminClient } from "@/lib/supabase/admin";

type ExportScope = "all" | "customers" | "businesses" | "staff";

const VALID_SCOPES = new Set<ExportScope>([
  "all",
  "customers",
  "businesses",
  "staff",
]);

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toISOString().replace("T", " ").slice(0, 19);
}

function summarizePermissions(perms: unknown): string {
  if (!perms || typeof perms !== "object") return "Standard";
  const record = perms as Record<string, unknown>;
  const labels: Array<[string, string]> = [
    ["can_bill", "Billing"],
    ["can_scan_qr", "Scan QR"],
    ["can_register_customers", "Customers"],
    ["can_manage_appointments", "Bookings"],
    ["can_manage_inventory", "Inventory"],
    ["can_view_cost_price", "Cost & Profit"],
    ["can_view_reports", "Reports"],
  ];
  const enabled = labels
    .filter(([key]) => Boolean(record[key]))
    .map(([, label]) => label);
  return enabled.length > 0 ? enabled.join(", ") : "Restricted";
}

export async function GET(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "super_admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const rawScope = (searchParams.get("scope") || "all").trim().toLowerCase();
  const scope: ExportScope = VALID_SCOPES.has(rawScope as ExportScope)
    ? (rawScope as ExportScope)
    : "all";

  const admin = createAdminClient();
  const needBusinesses = scope === "all" || scope === "businesses";
  const needStaff = scope === "all" || scope === "staff";
  const needCustomers = scope === "all" || scope === "customers";

  const [
    businessRes,
    empRes,
    salesRes,
    subRes,
    customersRes,
    linksRes,
    cardsRes,
  ] = await Promise.all([
    needBusinesses || needStaff
      ? admin
          .from("businesses")
          .select(
            "id, owner_id, name, slug, city, state, pincode, address, phone_e164, email, branch_count, approval_status, pilot_mode, created_at, business_categories(slug, name), user_profiles!businesses_owner_id_fkey(full_name, email, phone_e164)"
          )
          .order("created_at", { ascending: false })
          .limit(5000)
      : Promise.resolve({ data: [], error: null }),
    needBusinesses || needStaff
      ? admin
          .from("business_employees")
          .select(
            "id, business_id, branch_id, user_id, role_title, permissions, status, created_at, user_profiles!business_employees_user_id_fkey(full_name, email, phone_e164, is_active), business_branches(name)"
          )
          .order("created_at", { ascending: false })
          .limit(5000)
      : Promise.resolve({ data: [], error: null }),
    needBusinesses
      ? admin
          .from("sales")
          .select("business_id, total_amount, payment_status")
          .limit(10000)
      : Promise.resolve({ data: [], error: null }),
    needBusinesses
      ? admin
          .from("subscriptions")
          .select("owner_user_id, plan_code, status")
          .limit(5000)
      : Promise.resolve({ data: [], error: null }),
    needCustomers
      ? admin
          .from("customers")
          .select(
            "id, normalized_phone, marketing_opt_in, referral_code, created_at, user_profiles!customers_id_fkey(full_name, email, is_active)"
          )
          .order("created_at", { ascending: false })
          .limit(5000)
      : Promise.resolve({ data: [], error: null }),
    needCustomers || needBusinesses
      ? admin
          .from("customer_business_links")
          .select(
            "id, business_id, customer_user_id, full_name, phone_e164, email, marketing_consent, total_visits, total_spent, last_visit_at, created_at, businesses(name)"
          )
          .limit(10000)
      : Promise.resolve({ data: [], error: null }),
    needCustomers
      ? admin
          .from("loyalty_cards")
          .select(
            "id, customer_link_id, customer_business_links(customer_user_id, phone_e164)"
          )
          .limit(10000)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const sheets: XlsxSheetInput[] = [];
  const counts: Record<string, number> = {};

  // 1. Customers Sheet
  if (needCustomers) {
    const registeredPhones = new Set(
      (customersRes.data ?? [])
        .map((c) => c.normalized_phone)
        .filter((p): p is string => Boolean(p))
    );

    const linkStats = new Map<
      string,
      {
        shops: Set<string>;
        visits: number;
        spent: number;
        lastVisit: string | null;
      }
    >();
    const crmWalkIns = new Map<
      string,
      {
        fullName: string;
        email: string | null;
        marketingOptIn: boolean;
        shops: Set<string>;
        visits: number;
        spent: number;
        lastVisit: string | null;
        createdAt: string;
      }
    >();

    for (const l of linksRes.data ?? []) {
      const bizObj = Array.isArray(l.businesses)
        ? l.businesses[0]
        : l.businesses;
      const shopName = bizObj?.name ?? "Shop";

      if (l.customer_user_id) {
        const prev = linkStats.get(l.customer_user_id) ?? {
          shops: new Set<string>(),
          visits: 0,
          spent: 0,
          lastVisit: null,
        };
        prev.shops.add(shopName);
        prev.visits += Number(l.total_visits) || 0;
        prev.spent += Number(l.total_spent) || 0;
        if (
          l.last_visit_at &&
          (!prev.lastVisit || l.last_visit_at > prev.lastVisit)
        ) {
          prev.lastVisit = l.last_visit_at;
        }
        linkStats.set(l.customer_user_id, prev);
      } else if (l.phone_e164 && !registeredPhones.has(l.phone_e164)) {
        const prev = crmWalkIns.get(l.phone_e164) ?? {
          fullName: l.full_name || "Walk-in Customer",
          email: l.email ?? null,
          marketingOptIn: Boolean(l.marketing_consent),
          shops: new Set<string>(),
          visits: 0,
          spent: 0,
          lastVisit: null,
          createdAt: l.created_at,
        };
        prev.shops.add(shopName);
        prev.visits += Number(l.total_visits) || 0;
        prev.spent += Number(l.total_spent) || 0;
        if (l.email && !prev.email) prev.email = l.email;
        if (
          l.last_visit_at &&
          (!prev.lastVisit || l.last_visit_at > prev.lastVisit)
        ) {
          prev.lastVisit = l.last_visit_at;
        }
        crmWalkIns.set(l.phone_e164, prev);
      }
    }

    const cardCounts = new Map<string, number>();
    const crmCardCounts = new Map<string, number>();
    for (const c of cardsRes.data ?? []) {
      const link = Array.isArray(c.customer_business_links)
        ? c.customer_business_links[0]
        : c.customer_business_links;
      if (link?.customer_user_id) {
        cardCounts.set(
          link.customer_user_id,
          (cardCounts.get(link.customer_user_id) ?? 0) + 1
        );
      } else if (link?.phone_e164) {
        crmCardCounts.set(
          link.phone_e164,
          (crmCardCounts.get(link.phone_e164) ?? 0) + 1
        );
      }
    }

    const customerRows: XlsxSheetInput["rows"] = [];

    for (const c of customersRes.data ?? []) {
      const profile = Array.isArray(c.user_profiles)
        ? c.user_profiles[0]
        : c.user_profiles;
      const stats = linkStats.get(c.id);
      customerRows.push([
        profile?.full_name ?? "Customer",
        "Registered App",
        c.normalized_phone ?? "",
        profile?.email ?? "",
        stats ? stats.shops.size : 0,
        stats ? Array.from(stats.shops).join(", ") : "",
        stats ? stats.visits : 0,
        stats ? Math.round(stats.spent * 100) / 100 : 0,
        cardCounts.get(c.id) ?? 0,
        Boolean(c.marketing_opt_in),
        profile?.is_active === false ? "Suspended" : "Active",
        c.referral_code ?? "",
        formatDate(stats?.lastVisit),
        formatDate(c.created_at),
      ]);
    }

    for (const [phone, w] of crmWalkIns.entries()) {
      customerRows.push([
        w.fullName,
        "Shop Walk-In CRM",
        phone,
        w.email ?? "",
        w.shops.size,
        Array.from(w.shops).join(", "),
        w.visits,
        Math.round(w.spent * 100) / 100,
        crmCardCounts.get(phone) ?? 0,
        w.marketingOptIn,
        "Active",
        "",
        formatDate(w.lastVisit),
        formatDate(w.createdAt),
      ]);
    }

    counts.customers = customerRows.length;
    sheets.push({
      name: "Customers",
      headers: [
        "Customer Name",
        "Account Type",
        "Mobile Number",
        "Email",
        "Shops Connected",
        "Shop Names",
        "Total Visits",
        "Lifetime Spend (INR)",
        "Loyalty Cards",
        "Marketing Opt-In",
        "Account Status",
        "Referral Code",
        "Last Visit",
        "Joined At",
      ],
      rows: customerRows,
    });
  }

  // Shared business lookup map for both Businesses & Staff sheets
  const businessLookup = new Map<
    string,
    {
      name: string;
      categoryName: string;
      city: string;
      ownerName: string;
      ownerPhone: string;
    }
  >();

  const activeStaffCount = new Map<string, number>();
  for (const e of empRes.data ?? []) {
    if (e.status === "active") {
      activeStaffCount.set(
        e.business_id,
        (activeStaffCount.get(e.business_id) ?? 0) + 1
      );
    }
  }

  for (const b of businessRes.data ?? []) {
    const cat = Array.isArray(b.business_categories)
      ? b.business_categories[0]
      : b.business_categories;
    const owner = Array.isArray(b.user_profiles)
      ? b.user_profiles[0]
      : b.user_profiles;
    businessLookup.set(b.id, {
      name: b.name,
      categoryName: cat?.name ?? "Uncategorized",
      city: b.city ?? "",
      ownerName: owner?.full_name ?? "Owner",
      ownerPhone: owner?.phone_e164 ?? b.phone_e164 ?? "",
    });
  }

  // 2. Businesses & Owners Sheet
  if (needBusinesses) {
    const customerCountByBiz = new Map<string, number>();
    for (const l of linksRes.data ?? []) {
      customerCountByBiz.set(
        l.business_id,
        (customerCountByBiz.get(l.business_id) ?? 0) + 1
      );
    }

    const salesByBiz = new Map<string, { bills: number; gmv: number }>();
    for (const s of salesRes.data ?? []) {
      if (s.payment_status === "refunded") continue;
      const prev = salesByBiz.get(s.business_id) ?? { bills: 0, gmv: 0 };
      prev.bills += 1;
      prev.gmv += Number(s.total_amount) || 0;
      salesByBiz.set(s.business_id, prev);
    }

    const subByOwner = new Map<string, string>();
    for (const s of subRes.data ?? []) {
      if (s.status === "active" && s.owner_user_id) {
        subByOwner.set(s.owner_user_id, `${s.plan_code.toUpperCase()} Active`);
      } else if (
        s.status === "pending" &&
        s.owner_user_id &&
        !subByOwner.has(s.owner_user_id)
      ) {
        subByOwner.set(s.owner_user_id, `${s.plan_code.toUpperCase()} Pending`);
      }
    }

    const bizRows: XlsxSheetInput["rows"] = (businessRes.data ?? []).map((b) => {
      const cat = Array.isArray(b.business_categories)
        ? b.business_categories[0]
        : b.business_categories;
      const owner = Array.isArray(b.user_profiles)
        ? b.user_profiles[0]
        : b.user_profiles;
      const salesStat = salesByBiz.get(b.id) ?? { bills: 0, gmv: 0 };
      const planLabel =
        subByOwner.get(b.owner_id) ?? (b.pilot_mode ? "Free Pilot" : "Standard");

      return [
        b.name,
        b.slug,
        cat?.name ?? "Uncategorized",
        b.approval_status,
        planLabel,
        owner?.full_name ?? "Owner",
        owner?.phone_e164 ?? "",
        owner?.email ?? "",
        b.phone_e164 ?? "",
        b.email ?? "",
        b.city ?? "",
        b.state ?? "",
        b.pincode ?? "",
        b.address ?? "",
        Number(b.branch_count) || 1,
        activeStaffCount.get(b.id) ?? 0,
        customerCountByBiz.get(b.id) ?? 0,
        salesStat.bills,
        Math.round(salesStat.gmv * 100) / 100,
        formatDate(b.created_at),
      ];
    });

    counts.businesses = bizRows.length;
    sheets.push({
      name: "Businesses & Owners",
      headers: [
        "Business Name",
        "Business ID / Slug",
        "Category",
        "Approval Status",
        "Subscription Plan",
        "Owner Name",
        "Owner Mobile",
        "Owner Email",
        "Business Mobile",
        "Business Email",
        "City",
        "State",
        "Pincode",
        "Address",
        "Branches",
        "Active Staff Count",
        "Customers Count",
        "Completed Bills",
        "Total GMV (INR)",
        "Created At",
      ],
      rows: bizRows,
    });
  }

  // 3. Business Staff Sheet
  if (needStaff) {
    const staffRows: XlsxSheetInput["rows"] = (empRes.data ?? []).map((e) => {
      const profile = Array.isArray(e.user_profiles)
        ? e.user_profiles[0]
        : e.user_profiles;
      const branch = Array.isArray(e.business_branches)
        ? e.business_branches[0]
        : e.business_branches;
      const bizInfo = businessLookup.get(e.business_id);

      return [
        profile?.full_name ?? "Staff Member",
        e.role_title ?? "Staff",
        e.status,
        profile?.is_active === false ? "Blocked" : "Enabled",
        profile?.phone_e164 ?? "",
        profile?.email ?? "",
        bizInfo?.name ?? "Shop",
        bizInfo?.categoryName ?? "",
        bizInfo?.city ?? "",
        bizInfo?.ownerName ?? "",
        bizInfo?.ownerPhone ?? "",
        branch?.name ?? "Main / All Branches",
        summarizePermissions(e.permissions),
        formatDate(e.created_at),
      ];
    });

    counts.staff = staffRows.length;
    sheets.push({
      name: "Business Staff",
      headers: [
        "Staff Name",
        "Role / Designation",
        "Employment Status",
        "Login Account",
        "Staff Mobile",
        "Staff Email",
        "Business Name",
        "Category",
        "City",
        "Owner Name",
        "Owner Mobile",
        "Assigned Branch",
        "Permissions",
        "Added At",
      ],
      rows: staffRows,
    });
  }

  const xlsxBuffer = buildXlsxWorkbook(sheets);

  try {
    await admin.from("audit_logs").insert({
      actor_user_id: ctx.userId,
      action: "admin.excel_exported",
      entity_type: "platform",
      metadata: { scope, counts },
    });
  } catch {
    // Non-blocking audit log
  }

  const dateTag = new Date().toISOString().slice(0, 10);
  const filename =
    scope === "all"
      ? `localloop-superadmin-all-data-${dateTag}.xlsx`
      : `localloop-superadmin-${scope}-${dateTag}.xlsx`;

  return new NextResponse(new Uint8Array(xlsxBuffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
