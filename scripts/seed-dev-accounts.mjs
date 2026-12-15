import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

if (!url || !serviceKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local"
  );
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const ACCOUNTS = [
  {
    key: "super_admin",
    role: "super_admin",
    fullName: "LocalLoop Super Admin",
    email: "admin@localloop.in",
    phone: "+919000000001",
    password: "Admin@12345",
  },
  {
    key: "business_owner",
    role: "business_owner",
    fullName: "Ramesh Kumar (Owner)",
    email: "owner@localloop.in",
    phone: "+919000000002",
    password: "Owner@12345",
  },
  {
    key: "business_employee",
    role: "business_employee",
    fullName: "Suresh Staff (Cashier)",
    email: "staff@localloop.in",
    phone: "+919000000003",
    password: "Staff@12345",
  },
  {
    key: "customer",
    role: "customer",
    fullName: "Anitha Reddy (Customer)",
    email: "customer@localloop.in",
    phone: "+919000000004",
    password: "Customer@12345",
  },
];

async function ensureAuthUser(acc) {
  const { data: listed, error: listErr } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (listErr) throw listErr;

  const existing = listed.users.find(
    (u) => u.email?.toLowerCase() === acc.email.toLowerCase()
  );

  if (existing) {
    const { data: updated, error: updErr } =
      await admin.auth.admin.updateUserById(existing.id, {
        password: acc.password,
        email_confirm: true,
        user_metadata: { full_name: acc.fullName, phone_e164: acc.phone },
      });
    if (updErr) throw updErr;
    return updated.user;
  }

  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email: acc.email,
    password: acc.password,
    email_confirm: true,
    user_metadata: { full_name: acc.fullName, phone_e164: acc.phone },
  });
  if (createErr) throw createErr;
  return created.user;
}

async function main() {
  const createdIds = {};

  for (const acc of ACCOUNTS) {
    const user = await ensureAuthUser(acc);
    createdIds[acc.key] = user.id;

    const { error: profErr } = await admin.from("user_profiles").upsert({
      id: user.id,
      full_name: acc.fullName,
      email: acc.email,
      phone_e164: acc.phone,
      is_active: true,
    });
    if (profErr) throw profErr;

    const { error: roleErr } = await admin
      .from("user_roles")
      .upsert(
        { user_id: user.id, role: acc.role },
        { onConflict: "user_id,role" }
      );
    if (roleErr) throw roleErr;
  }

  // Ensure seeded Business Owner owns a demo Grocery Store
  const ownerId = createdIds.business_owner;
  const { data: category } = await admin
    .from("business_categories")
    .select("id, default_modules")
    .eq("slug", "grocery")
    .single();

  if (!category) {
    throw new Error(
      "business_categories table is empty. Run 0001_phase1_core_auth_rbac.sql first."
    );
  }

  let { data: business } = await admin
    .from("businesses")
    .select("id")
    .eq("owner_id", ownerId)
    .maybeSingle();

  if (!business) {
    const { data: newBiz, error: bizErr } = await admin
      .from("businesses")
      .insert({
        owner_id: ownerId,
        category_id: category.id,
        name: "Sri Sai Kirana Mart",
        slug: "sri-sai-kirana-mart-demo",
        description: "Pilot grocery and daily essentials store",
        phone_e164: "+919000000002",
        email: "owner@localloop.in",
        city: "Korutla",
        address: "Main Road, Korutla",
        branch_count: 1,
        approval_status: "approved",
        pilot_mode: true,
      })
      .select("id")
      .single();
    if (bizErr) throw bizErr;
    business = newBiz;

    await admin.from("business_branches").insert({
      business_id: business.id,
      name: "Main Branch",
      address: "Main Road, Korutla",
      phone_e164: "+919000000002",
      is_primary: true,
    });

    await admin.from("business_settings").upsert({
      business_id: business.id,
      currency: "INR",
      tax_enabled: false,
      loyalty_enabled: true,
      enabled_modules: category.default_modules ?? {},
    });
  }

  // Link Employee to the Business Owner's store
  const employeeId = createdIds.business_employee;
  const { error: empErr } = await admin.from("business_employees").upsert(
    {
      business_id: business.id,
      user_id: employeeId,
      role_title: "Store Cashier",
      status: "active",
      invited_by: ownerId,
      permissions: {
        can_bill: true,
        can_scan_qr: true,
        can_register_customers: true,
        can_manage_appointments: false,
        can_manage_inventory: true,
        can_view_cost_price: false,
        can_view_reports: false,
      },
    },
    { onConflict: "business_id,user_id" }
  );
  if (empErr) throw empErr;

  // Ensure Customer row exists
  const customerId = createdIds.customer;
  const { error: custErr } = await admin.from("customers").upsert({
    id: customerId,
    normalized_phone: "+919000000004",
    marketing_opt_in: true,
    referral_code: `LL-${crypto.createHash("sha256").update(customerId).digest("hex").slice(0, 6).toUpperCase()}`,
  });
  if (custErr) throw custErr;

  console.log("Seeded all 4 LocalLoop test accounts successfully.");
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
