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

function daysOffsetIso(daysDelta) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysDelta);
  return d.toISOString();
}

function daysOffsetDate(daysDelta) {
  return daysOffsetIso(daysDelta).slice(0, 10);
}

async function main() {
  // 1. Lookup seeded dev accounts
  const { data: listed, error: listErr } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (listErr) throw listErr;

  const findUser = (email) =>
    listed.users.find((u) => u.email?.toLowerCase() === email);

  const adminUser = findUser("admin@localloop.in");
  const ownerUser = findUser("owner@localloop.in");
  const staffUser = findUser("staff@localloop.in");
  const customerUser = findUser("customer@localloop.in");

  if (!adminUser || !ownerUser || !staffUser || !customerUser) {
    throw new Error(
      "Core dev accounts not found. Run `npm run seed:dev` first."
    );
  }

  // 2. Lookup owner's primary business (Sri Sai Kirana Mart)
  const { data: business, error: bizErr } = await admin
    .from("businesses")
    .select("id, name, owner_id")
    .eq("owner_id", ownerUser.id)
    .single();

  if (bizErr || !business) {
    throw new Error("Owner business not found. Run `npm run seed:dev` first.");
  }

  const bid = business.id;
  const { data: mainBranch } = await admin
    .from("business_branches")
    .select("id")
    .eq("business_id", bid)
    .limit(1)
    .maybeSingle();
  const branchId = mainBranch?.id ?? null;

  // Guard: avoid duplicating 1-week seed if already seeded
  const { data: existingSettings } = await admin
    .from("business_settings")
    .select("enabled_modules")
    .eq("business_id", bid)
    .maybeSingle();

  const existingModules =
    (existingSettings?.enabled_modules && typeof existingSettings.enabled_modules === "object"
      ? existingSettings.enabled_modules
      : {}) || {};

  if (!existingModules.upi_id) {
    await admin.from("business_settings").upsert({
      business_id: bid,
      enabled_modules: { ...existingModules, upi_id: "srisai.kirana@okaxis" },
    });
  }

  const { count: existingWeekSales } = await admin
    .from("sales")
    .select("id", { count: "exact", head: true })
    .eq("business_id", bid)
    .like("idempotency_key", "seed-week-%");

  if ((existingWeekSales ?? 0) > 0) {
    console.log(
      "1-week realistic dataset already present for Sri Sai Kirana Mart. Skipping duplicate inserts."
    );
    return;
  }

  console.log(`Seeding 1-week realistic data for ${business.name}...`);

  // 3. Product Categories & Products + Batches
  const { data: prodCat } = await admin
    .from("product_categories")
    .upsert(
      { business_id: bid, name: "Groceries & Essentials", slug: "groceries" },
      { onConflict: "business_id,slug" }
    )
    .select("id")
    .single();

  const { data: dairyCat } = await admin
    .from("product_categories")
    .upsert(
      { business_id: bid, name: "Dairy & Beverages", slug: "dairy-beverages" },
      { onConflict: "business_id,slug" }
    )
    .select("id")
    .single();

  const catalogSpec = [
    {
      name: "Sona Masoori Rice 25 kg",
      sku: "RICE-25KG",
      barcode: "890100100001",
      brand: "Lalitha",
      unit: "bag",
      catId: prodCat?.id ?? null,
      trackExpiry: true,
      lowThreshold: 5,
      batchNumber: "RICE-DEC26",
      expiryDate: daysOffsetDate(180),
      purchaseCost: 1050,
      mrp: 1400,
      sellingPrice: 1250,
      qtyPurchased: 25,
      qtyAvailable: 14,
      clearancePrice: null,
      clearanceApproved: false,
      isBlocked: false,
    },
    {
      name: "Fresh Cow Milk 500 ml",
      sku: "MILK-500",
      barcode: "890100100002",
      brand: "Vijaya Dairy",
      unit: "packet",
      catId: dairyCat?.id ?? null,
      trackExpiry: true,
      lowThreshold: 10,
      batchNumber: "MLK-EXP2D",
      expiryDate: daysOffsetDate(2), // Expiring in 2 days!
      purchaseCost: 24,
      mrp: 30,
      sellingPrice: 28,
      qtyPurchased: 40,
      qtyAvailable: 12,
      clearancePrice: 22,
      clearanceApproved: true,
      isBlocked: false,
    },
    {
      name: "Butter Biscuits Family Pack",
      sku: "BISC-250",
      barcode: "890100100003",
      brand: "Britannia",
      unit: "pack",
      catId: prodCat?.id ?? null,
      trackExpiry: true,
      lowThreshold: 8,
      batchNumber: "BSC-EXP10D",
      expiryDate: daysOffsetDate(10), // Expiring within 15 days
      purchaseCost: 35,
      mrp: 50,
      sellingPrice: 45,
      qtyPurchased: 30,
      qtyAvailable: 9,
      clearancePrice: null,
      clearanceApproved: false,
      isBlocked: false,
    },
    {
      name: "Toor Dal 1 kg",
      sku: "DAL-1KG",
      barcode: "890100100004",
      brand: "Kirana Gold",
      unit: "kg",
      catId: prodCat?.id ?? null,
      trackExpiry: true,
      lowThreshold: 8, // Low stock alert (3 left <= 8)
      batchNumber: "DAL-DEC01",
      expiryDate: daysOffsetDate(210),
      purchaseCost: 130,
      mrp: 175,
      sellingPrice: 160,
      qtyPurchased: 15,
      qtyAvailable: 3,
      clearancePrice: null,
      clearanceApproved: false,
      isBlocked: false,
    },
    {
      name: "Extra Virgin Olive Oil 500 ml",
      sku: "OIL-500",
      barcode: "890100100005",
      brand: "Figaro",
      unit: "bottle",
      catId: prodCat?.id ?? null,
      trackExpiry: true,
      lowThreshold: 2, // Slow-moving: 8 left, 0 sales!
      batchNumber: "OIL-SLOW1",
      expiryDate: daysOffsetDate(240),
      purchaseCost: 420,
      mrp: 599,
      sellingPrice: 540,
      qtyPurchased: 8,
      qtyAvailable: 8,
      clearancePrice: null,
      clearanceApproved: false,
      isBlocked: false,
    },
    {
      name: "Plain Curd Cup 200 g (Expired Batch)",
      sku: "CURD-200",
      barcode: "890100100006",
      brand: "Heritage",
      unit: "cup",
      catId: dairyCat?.id ?? null,
      trackExpiry: true,
      lowThreshold: 5,
      batchNumber: "CRD-OLD1",
      expiryDate: daysOffsetDate(-2), // Expired 2 days ago (blocked)
      purchaseCost: 16,
      mrp: 25,
      sellingPrice: 22,
      qtyPurchased: 15,
      qtyAvailable: 4,
      clearancePrice: null,
      clearanceApproved: false,
      isBlocked: true,
    },
  ];

  const seededProducts = {};
  for (const item of catalogSpec) {
    const { data: prod, error: pErr } = await admin
      .from("products")
      .insert({
        business_id: bid,
        category_id: item.catId,
        name: item.name,
        sku: item.sku,
        barcode: item.barcode,
        brand: item.brand,
        unit: item.unit,
        track_expiry: item.trackExpiry,
        low_stock_threshold: item.lowThreshold,
      })
      .select("id, name, unit")
      .single();
    if (pErr) throw pErr;

    const { data: variant, error: vErr } = await admin
      .from("product_variants")
      .insert({
        business_id: bid,
        product_id: prod.id,
        variant_name: "Standard",
        sku: item.sku,
        barcode: item.barcode,
        purchase_cost: item.purchaseCost,
        mrp: item.mrp,
        selling_price: item.sellingPrice,
      })
      .select("id")
      .single();
    if (vErr) throw vErr;

    const { data: batch, error: bErr } = await admin
      .from("product_batches")
      .insert({
        business_id: bid,
        branch_id: branchId,
        product_id: prod.id,
        variant_id: variant.id,
        batch_number: item.batchNumber,
        supplier_name: "ABC Traders",
        expiry_date: item.expiryDate,
        purchase_cost: item.purchaseCost,
        mrp: item.mrp,
        selling_price: item.sellingPrice,
        clearance_price: item.clearancePrice,
        clearance_approved: item.clearanceApproved,
        qty_purchased: item.qtyPurchased,
        qty_available: item.qtyAvailable,
        is_blocked: item.isBlocked,
      })
      .select("id")
      .single();
    if (bErr) throw bErr;

    seededProducts[item.sku] = {
      ...item,
      productId: prod.id,
      variantId: variant.id,
      batchId: batch.id,
    };
  }

  // 4. Suppliers, Purchases & Operating Expenses
  const { data: sup1 } = await admin
    .from("suppliers")
    .insert({
      business_id: bid,
      name: "ABC Wholesale Traders",
      contact_person: "Srinivas Rao",
      phone_e164: "+919848011223",
      outstanding_balance: 8500,
    })
    .select("id")
    .single();

  const { data: sup2 } = await admin
    .from("suppliers")
    .insert({
      business_id: bid,
      name: "Vijaya Dairy Distributors",
      contact_person: "Prakash Goud",
      phone_e164: "+919848099887",
      outstanding_balance: 0,
    })
    .select("id")
    .single();

  if (sup1) {
    const rice = seededProducts["RICE-25KG"];
    const { data: pur1 } = await admin
      .from("purchases")
      .insert({
        business_id: bid,
        branch_id: branchId,
        supplier_id: sup1.id,
        invoice_number: "INV-ABC-101",
        invoice_date: daysOffsetDate(-6),
        subtotal_amount: 26250,
        tax_amount: 0,
        total_amount: 26250,
        paid_amount: 17750,
        payment_status: "partial",
        notes: "Weekly rice & staples restock",
        created_by: ownerUser.id,
      })
      .select("id")
      .single();

    if (pur1 && rice) {
      await admin.from("purchase_items").insert({
        business_id: bid,
        purchase_id: pur1.id,
        product_id: rice.productId,
        variant_id: rice.variantId,
        batch_id: rice.batchId,
        batch_number: rice.batchNumber,
        expiry_date: rice.expiryDate,
        quantity: 25,
        unit_cost: 1050,
        line_total: 26250,
      });
    }
  }

  if (sup2) {
    await admin.from("purchases").insert({
      business_id: bid,
      branch_id: branchId,
      supplier_id: sup2.id,
      invoice_number: "INV-VD-204",
      invoice_date: daysOffsetDate(-4),
      subtotal_amount: 4200,
      tax_amount: 0,
      total_amount: 4200,
      paid_amount: 4200,
      payment_status: "paid",
      notes: "Dairy & beverages weekly crate",
      created_by: ownerUser.id,
    });
  }

  // Expenses
  const expCats = [
    { name: "Shop Rent", slug: "rent" },
    { name: "Electricity", slug: "electricity" },
    { name: "Staff Salaries", slug: "salaries" },
    { name: "Transport", slug: "transport" },
  ];
  const expCatMap = {};
  for (const ec of expCats) {
    const { data: row } = await admin
      .from("expense_categories")
      .upsert(
        { business_id: bid, name: ec.name, slug: ec.slug },
        { onConflict: "business_id,slug" }
      )
      .select("id")
      .single();
    if (row) expCatMap[ec.slug] = row.id;
  }

  await admin.from("expenses").insert([
    {
      business_id: bid,
      branch_id: branchId,
      category_id: expCatMap.rent ?? null,
      title: "December Shop Rent",
      amount: 6500,
      expense_date: daysOffsetDate(-6),
      payment_method: "bank_transfer",
      recorded_by: ownerUser.id,
    },
    {
      business_id: bid,
      branch_id: branchId,
      category_id: expCatMap.electricity ?? null,
      title: "Electricity & Freezer Power Bill",
      amount: 1450,
      expense_date: daysOffsetDate(-3),
      payment_method: "upi",
      recorded_by: ownerUser.id,
    },
    {
      business_id: bid,
      branch_id: branchId,
      category_id: expCatMap.salaries ?? null,
      title: "Weekly Helper Advance",
      amount: 2200,
      expense_date: daysOffsetDate(-1),
      payment_method: "cash",
      recorded_by: ownerUser.id,
    },
    {
      business_id: bid,
      branch_id: branchId,
      category_id: expCatMap.transport ?? null,
      title: "Auto Freight for Rice Bags",
      amount: 450,
      expense_date: daysOffsetDate(-6),
      payment_method: "cash",
      recorded_by: ownerUser.id,
    },
  ]);

  // 5. CRM Customers (including customer@localloop.in + inactive & high-value customers)
  const crmSeed = [
    {
      customer_user_id: customerUser.id,
      phone_e164: "+919000000004",
      full_name: "Anitha Reddy (Customer)",
      email: "customer@localloop.in",
      birthday: "1994-12-22",
      total_visits: 6,
      total_spent: 5420,
      first_visit_at: daysOffsetIso(-25),
      last_visit_at: daysOffsetIso(-1),
      marketing_consent: true,
      whatsapp_consent: true,
      sms_consent: true,
      email_consent: true,
      is_favourite: true,
    },
    {
      customer_user_id: null,
      phone_e164: "+919849012345",
      full_name: "Venkatesh Mudiraj",
      email: null,
      birthday: null,
      total_visits: 5,
      total_spent: 6850,
      first_visit_at: daysOffsetIso(-20),
      last_visit_at: daysOffsetIso(0),
      marketing_consent: true,
      whatsapp_consent: true,
      sms_consent: false,
      email_consent: false,
      is_favourite: false,
    },
    {
      customer_user_id: null,
      phone_e164: "+919701122334",
      full_name: "Lakshmi Narayana",
      email: "lakshmi@example.com",
      birthday: null,
      total_visits: 3,
      total_spent: 1950,
      first_visit_at: daysOffsetIso(-55),
      last_visit_at: daysOffsetIso(-38), // Inactive 38 days + opted in
      marketing_consent: true,
      whatsapp_consent: true,
      sms_consent: true,
      email_consent: true,
      is_favourite: false,
    },
    {
      customer_user_id: null,
      phone_e164: "+919912345678",
      full_name: "Kiran Kumar",
      email: null,
      birthday: null,
      total_visits: 2,
      total_spent: 880,
      first_visit_at: daysOffsetIso(-48),
      last_visit_at: daysOffsetIso(-34), // Inactive 34 days + opted out
      marketing_consent: false,
      whatsapp_consent: false,
      sms_consent: false,
      email_consent: false,
      is_favourite: false,
    },
    {
      customer_user_id: null,
      phone_e164: "+919666777888",
      full_name: "Padma Sri",
      email: null,
      birthday: "1998-12-19",
      total_visits: 1,
      total_spent: 420,
      first_visit_at: daysOffsetIso(-2),
      last_visit_at: daysOffsetIso(-2),
      marketing_consent: true,
      whatsapp_consent: true,
      sms_consent: false,
      email_consent: false,
      is_favourite: false,
    },
  ];

  const crmLinksByPhone = {};
  for (const c of crmSeed) {
    const { data: link, error: lErr } = await admin
      .from("customer_business_links")
      .upsert(
        {
          business_id: bid,
          ...c,
          consent_updated_at: c.marketing_consent ? daysOffsetIso(-7) : null,
        },
        { onConflict: "business_id,phone_e164" }
      )
      .select("id, phone_e164, full_name")
      .single();
    if (lErr) throw lErr;
    crmLinksByPhone[c.phone_e164] = link;
  }

  // 6. 1-Week Sales History (Owner + Cashier staff@localloop.in)
  const rice = seededProducts["RICE-25KG"];
  const milk = seededProducts["MILK-500"];
  const bisc = seededProducts["BISC-250"];
  const dal = seededProducts["DAL-1KG"];

  const weekSales = [
    {
      dayOffset: -6,
      cashier: ownerUser.id,
      customer: crmLinksByPhone["+919000000004"],
      method: "upi",
      discount: 50,
      items: [
        { prod: rice, qty: 2 },
        { prod: dal, qty: 2 },
      ],
    },
    {
      dayOffset: -5,
      cashier: staffUser.id,
      customer: crmLinksByPhone["+919849012345"],
      method: "cash",
      discount: 0,
      items: [
        { prod: rice, qty: 3 },
        { prod: bisc, qty: 4 },
      ],
    },
    {
      dayOffset: -4,
      cashier: staffUser.id,
      customer: crmLinksByPhone["+919000000004"],
      method: "upi",
      discount: 0,
      items: [
        { prod: milk, qty: 6 },
        { prod: bisc, qty: 3 },
      ],
    },
    {
      dayOffset: -3,
      cashier: ownerUser.id,
      customer: crmLinksByPhone["+919849012345"],
      method: "card",
      discount: 100,
      items: [
        { prod: rice, qty: 2 },
        { prod: dal, qty: 3 },
      ],
    },
    {
      dayOffset: -2,
      cashier: staffUser.id,
      customer: crmLinksByPhone["+919666777888"],
      method: "upi",
      discount: 0,
      items: [
        { prod: dal, qty: 2 },
        { prod: bisc, qty: 2 },
      ],
    },
    {
      dayOffset: -1,
      cashier: staffUser.id,
      customer: crmLinksByPhone["+919000000004"],
      method: "upi",
      discount: 25,
      items: [
        { prod: rice, qty: 1 },
        { prod: milk, qty: 4 },
      ],
    },
    {
      dayOffset: 0,
      cashier: staffUser.id,
      customer: crmLinksByPhone["+919849012345"],
      method: "cash",
      discount: 0,
      items: [
        { prod: rice, qty: 2 },
        { prod: milk, qty: 4 },
        { prod: dal, qty: 2 },
      ],
    },
  ];

  const createdSales = [];
  for (let idx = 0; idx < weekSales.length; idx++) {
    const s = weekSales[idx];
    const subtotal = s.items.reduce(
      (sum, it) => sum + it.prod.sellingPrice * it.qty,
      0
    );
    const cogs = s.items.reduce(
      (sum, it) => sum + it.prod.purchaseCost * it.qty,
      0
    );
    const total = Math.max(0, subtotal - s.discount);
    const soldAt = daysOffsetIso(s.dayOffset);

    const { data: saleRow, error: sErr } = await admin
      .from("sales")
      .insert({
        business_id: bid,
        branch_id: branchId,
        bill_number: `LL-WK-${String(idx + 1).padStart(3, "0")}`,
        idempotency_key: `seed-week-${idx + 1}`,
        customer_link_id: s.customer.id,
        customer_name: s.customer.full_name,
        customer_phone_e164: s.customer.phone_e164,
        subtotal_amount: subtotal,
        discount_amount: s.discount,
        tax_amount: 0,
        total_amount: total,
        cogs_amount: cogs,
        payment_method: s.method,
        payment_status: "paid",
        cashier_user_id: s.cashier,
        sold_at: soldAt,
      })
      .select("id, total_amount")
      .single();
    if (sErr) throw sErr;

    createdSales.push(saleRow);

    await admin.from("sale_items").insert(
      s.items.map((it) => ({
        business_id: bid,
        sale_id: saleRow.id,
        item_type: "product",
        product_id: it.prod.productId,
        variant_id: it.prod.variantId,
        batch_id: it.prod.batchId,
        item_name: it.prod.name,
        unit: it.prod.unit,
        quantity: it.qty,
        unit_price: it.prod.sellingPrice,
        unit_cost: it.prod.purchaseCost,
        line_total: it.prod.sellingPrice * it.qty,
        created_at: soldAt,
      }))
    );

    await admin.from("payments").insert({
      business_id: bid,
      sale_id: saleRow.id,
      amount: total,
      payment_method: s.method,
      received_by: s.cashier,
      paid_at: soldAt,
    });
  }

  // 7. Loyalty Program, Digital QR Card, Unlocked Reward & Coupons
  const { data: prog } = await admin
    .from("loyalty_programs")
    .upsert(
      {
        business_id: bid,
        name: "Sri Sai Kirana Rewards",
        program_type: "points_based",
        visits_required: 7,
        points_per_100: 1,
        points_to_redeem: 10,
        spend_milestone_amount: 2000,
        min_spend_per_visit: 50,
        reward_type: "fixed_discount",
        reward_title: "₹50 Loyalty Cashback Voucher",
        reward_value: 50,
        is_active: true,
      },
      { onConflict: "business_id" }
    )
    .select("id")
    .single();

  const anithaLink = crmLinksByPhone["+919000000004"];
  if (prog && anithaLink) {
    const { data: card } = await admin
      .from("loyalty_cards")
      .upsert(
        {
          business_id: bid,
          customer_link_id: anithaLink.id,
          program_id: prog.id,
          card_code: "LL-KIRANA-ANITHA01",
          current_visits: 6,
          lifetime_visits: 6,
          points_balance: 14,
          lifetime_points: 24,
          last_credited_at: daysOffsetIso(-1),
        },
        { onConflict: "business_id,customer_link_id" }
      )
      .select("id")
      .single();

    if (card) {
      await admin.from("rewards").insert({
        business_id: bid,
        card_id: card.id,
        customer_link_id: anithaLink.id,
        title: "₹50 Loyalty Cashback Voucher",
        reward_type: "fixed_discount",
        reward_value: 50,
        status: "available",
      });
    }
  }

  await admin.from("coupons").upsert(
    [
      {
        business_id: bid,
        code: "WEEKEND10",
        title: "10% Off Weekly Groceries",
        discount_type: "percentage",
        discount_value: 10,
        min_order_amount: 300,
        max_discount_amount: 150,
        times_redeemed: 4,
        is_active: true,
      },
      {
        business_id: bid,
        code: "MILKCLEAR",
        title: "Clearance ₹25 Off Dairy & Snacks",
        discount_type: "fixed",
        discount_value: 25,
        min_order_amount: 100,
        times_redeemed: 2,
        is_active: true,
      },
    ],
    { onConflict: "business_id,code" }
  );

  // 8. Phase 9 Notifications & Marketing (if 0009 migration applied)
  try {
    const { data: camp } = await admin
      .from("marketing_campaigns")
      .insert({
        business_id: bid,
        title: "Weekend Fresh Dairy Clearance",
        campaign_type: "clearance_offer",
        channel: "in_app",
        target_segment: "all_opted_in",
        coupon_code: "MILKCLEAR",
        message_body:
          "Hi {{customer_name}}, fresh cow milk & biscuits are on clearance this week at {{business_name}}! Use code MILKCLEAR at checkout.",
        status: "sent",
        eligible_count: 4,
        sent_count: 4,
        skipped_no_consent_count: 1,
        created_by: ownerUser.id,
        sent_at: daysOffsetIso(-1),
      })
      .select("id")
      .single();

    if (camp && anithaLink) {
      await admin.from("notifications").insert({
        business_id: bid,
        customer_link_id: anithaLink.id,
        customer_user_id: customerUser.id,
        campaign_id: camp.id,
        notification_type: "clearance",
        title: "Weekend Fresh Dairy Clearance",
        body: `Hi ${anithaLink.full_name}, fresh cow milk & biscuits are on clearance this week at ${business.name}! Use code MILKCLEAR at checkout.`,
        coupon_code: "MILKCLEAR",
        is_read: false,
      });
    }
  } catch {
    // Non-blocking if Phase 9 SQL not yet run
  }

  // 9. Extra Pending Salon Business (separate owner so owner@localloop.in stays 100% Kirana)
  const { data: salonCat } = await admin
    .from("business_categories")
    .select("id")
    .eq("slug", "salon")
    .maybeSingle();

  if (salonCat) {
    let salonOwner = findUser("salon@localloop.in");
    if (!salonOwner) {
      const { data: createdSalon } = await admin.auth.admin.createUser({
        email: "salon@localloop.in",
        password: "Salon@12345",
        email_confirm: true,
        user_metadata: {
          full_name: "Priya Salon Owner",
          phone_e164: "+919000000012",
        },
      });
      salonOwner = createdSalon?.user;
    }

    if (salonOwner) {
      await admin.from("user_profiles").upsert({
        id: salonOwner.id,
        full_name: "Priya Salon Owner",
        email: "salon@localloop.in",
        phone_e164: "+919000000012",
        is_active: true,
      });
      await admin
        .from("user_roles")
        .upsert(
          { user_id: salonOwner.id, role: "business_owner" },
          { onConflict: "user_id,role" }
        );
      await admin.from("businesses").upsert(
        {
          owner_id: salonOwner.id,
          category_id: salonCat.id,
          name: "Glamour Glow Salon",
          slug: "glamour-glow-salon-demo",
          city: "Korutla",
          phone_e164: "+919000000012",
          branch_count: 1,
          approval_status: "pending",
          pilot_mode: true,
        },
        { onConflict: "slug" }
      );
    }
  }

  // Support ticket for Super Admin
  try {
    await admin.from("support_tickets").insert({
      reporter_user_id: ownerUser.id,
      business_id: bid,
      subject: "Barcode scanner setup for Kirana counter",
      description:
        "We connected a USB barcode scanner at Counter 1 and want tips on bulk CSV product uploads.",
      priority: "normal",
      status: "open",
    });
  } catch {
    // Non-blocking if Phase 10 SQL not yet run
  }

  console.log("1-week realistic dataset seeded cleanly!");
}

main().catch((err) => {
  console.error("1-week seed failed:", err);
  process.exit(1);
});
