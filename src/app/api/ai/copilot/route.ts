import { NextResponse } from "next/server";
import { answerBusinessQuestionDeterministic } from "@/lib/ai/assistant";
import { loadGroundedBusinessContext } from "@/lib/ai/business-context";
import {
  answerAdminCopilot,
  answerCustomerCopilot,
  answerEmployeeCopilot,
  parseInventoryInsertCommand,
  type ParsedProductInsert,
} from "@/lib/ai/copilot";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole, type AppRole } from "@/lib/auth/roles";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { copilotRequestSchema } from "@/lib/validators/copilot";

function resolveActiveRole(
  userRoles: AppRole[],
  requested?: string | null
): AppRole {
  if (
    requested &&
    ["super_admin", "business_owner", "business_employee", "customer"].includes(
      requested
    ) &&
    hasRequiredRole(userRoles, requested as AppRole)
  ) {
    return requested as AppRole;
  }
  if (hasRequiredRole(userRoles, "super_admin")) return "super_admin";
  if (hasRequiredRole(userRoles, "business_owner")) return "business_owner";
  if (hasRequiredRole(userRoles, "business_employee")) return "business_employee";
  return "customer";
}

async function insertInventoryProductForBusiness(params: {
  businessId: string;
  actorUserId: string;
  product: ParsedProductInsert;
}) {
  const admin = createAdminClient();
  const { product } = params;

  const { data: prod, error: pErr } = await admin
    .from("products")
    .insert({
      business_id: params.businessId,
      name: product.name,
      unit: product.unit || "pcs",
      track_expiry: Boolean(product.expiryDate),
      low_stock_threshold: 5,
    })
    .select("id, name, unit")
    .single();

  if (pErr || !prod) {
    return {
      ok: false as const,
      error: pErr?.message ?? "Failed to create product.",
    };
  }

  const { data: variant, error: vErr } = await admin
    .from("product_variants")
    .insert({
      business_id: params.businessId,
      product_id: prod.id,
      variant_name: "Standard",
      purchase_cost: product.purchaseCost,
      mrp: product.mrp,
      selling_price: product.sellingPrice,
    })
    .select("id")
    .single();

  if (vErr || !variant) {
    return {
      ok: false as const,
      error: vErr?.message ?? "Failed to create product variant.",
    };
  }

  const { data: batch, error: bErr } = await admin
    .from("product_batches")
    .insert({
      business_id: params.businessId,
      product_id: prod.id,
      variant_id: variant.id,
      batch_number: `AI-${Date.now().toString(36).toUpperCase()}`,
      expiry_date: product.expiryDate,
      purchase_cost: product.purchaseCost,
      mrp: product.mrp,
      selling_price: product.sellingPrice,
      qty_purchased: product.qty,
      qty_available: product.qty,
    })
    .select("id")
    .single();

  if (bErr || !batch) {
    return {
      ok: false as const,
      error: bErr?.message ?? "Failed to create stock batch.",
    };
  }

  await admin.from("inventory_movements").insert({
    business_id: params.businessId,
    product_id: prod.id,
    variant_id: variant.id,
    batch_id: batch.id,
    movement_type: "manual_add",
    quantity_delta: product.qty,
    unit_cost: product.purchaseCost,
    reason: "Inserted via AI Copilot",
    actor_user_id: params.actorUserId,
  });

  return { ok: true as const, prod };
}

export async function POST(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`copilot:${ctx.userId}`, 40, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `AI limit reached. Retry in ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = copilotRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request." },
      { status: 400 }
    );
  }

  const activeRole = resolveActiveRole(
    ctx.roles,
    typeof body.role === "string" ? body.role : null
  );
  const { question, structuredProduct } = parsed.data;
  const admin = createAdminClient();

  // 1. BUSINESS OWNER
  if (activeRole === "business_owner") {
    const biz = ctx.ownedBusinesses[0];
    if (!biz) {
      return NextResponse.json(
        {
          reply: {
            answer:
              "You don't have a business profile set up yet. Register or configure your business first.",
            highlights: [],
            suggestedAction: "Go to Vendor Dashboard",
            suggestedHref: "/vendor",
          },
        },
        { status: 200 }
      );
    }

    // Handle structured or natural-language inventory insert
    if (structuredProduct) {
      const res = await insertInventoryProductForBusiness({
        businessId: biz.id,
        actorUserId: ctx.userId,
        product: {
          ...structuredProduct,
          expiryDate: structuredProduct.expiryDate ?? null,
        },
      });
      if (!res.ok) {
        return NextResponse.json({ error: res.error }, { status: 400 });
      }
      return NextResponse.json({
        mutated: true,
        reply: {
          answer: `Inserted "${structuredProduct.name}" into ${biz.name}'s inventory!`,
          highlights: [
            `Purchase Cost: ₹${structuredProduct.purchaseCost} | MRP: ₹${structuredProduct.mrp} | Selling Price: ₹${structuredProduct.sellingPrice}`,
            `Quantity Added: ${structuredProduct.qty} ${structuredProduct.unit}`,
            structuredProduct.expiryDate
              ? `Expiry Date: ${structuredProduct.expiryDate}`
              : "No expiry date set",
          ],
          suggestedAction: "View in Inventory & Batches",
          suggestedHref: "/vendor/inventory",
        },
      });
    }

    const insertCheck = parseInventoryInsertCommand(question);
    if (insertCheck.isInsertIntent) {
      if (!insertCheck.ok) {
        return NextResponse.json({
          showQuickInsertForm: true,
          reply: {
            answer: insertCheck.hint,
            highlights: [
              'Example: "insert product Tata Salt 1kg cost 20 mrp 28 price 25 qty 30"',
              "Or fill the Quick Add Product form below.",
            ],
            suggestedAction: "Open Inventory & Batches",
            suggestedHref: "/vendor/inventory",
          },
        });
      }
      const res = await insertInventoryProductForBusiness({
        businessId: biz.id,
        actorUserId: ctx.userId,
        product: insertCheck.product,
      });
      if (!res.ok) {
        return NextResponse.json({ error: res.error }, { status: 400 });
      }
      const p = insertCheck.product;
      return NextResponse.json({
        mutated: true,
        reply: {
          answer: `Done! Inserted "${p.name}" into ${biz.name}'s inventory.`,
          highlights: [
            `Purchase Cost: ₹${p.purchaseCost} | MRP: ₹${p.mrp} | Selling Price: ₹${p.sellingPrice}`,
            `Stock Added: ${p.qty} ${p.unit}`,
          ],
          suggestedAction: "Open Inventory & Batches",
          suggestedHref: "/vendor/inventory",
        },
      });
    }

    // Payment clarity check
    if (/(payment|billing|razorpay|not real|fake payment)/.test(question.toLowerCase())) {
      const groundedCtx = await loadGroundedBusinessContext({
        businessId: biz.id,
        businessName: biz.name,
        categorySlug: biz.category_slug,
      });
      return NextResponse.json({
        reply: {
          answer: `In POS Billing (/vendor/pos), invoices, stock deductions, and loyalty points are saved for real in PostgreSQL, while the customer pays your shop directly via your Cash drawer, UPI QR, or Card machine. On the Subscription page (/vendor/billing), Razorpay charges are paused because ${biz.name} is in Free Pilot Mode (no money is charged during pilot).`,
          highlights: [
            `Recorded monthly POS sales: ₹${groundedCtx.monthlySalesRevenue.toLocaleString("en-IN")}`,
            "To enable live SaaS Razorpay payments later, add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET & ALLOW_PAID_CHECKOUT=true in .env.local.",
          ],
          suggestedAction: "Open POS Billing",
          suggestedHref: "/vendor/pos",
        },
      });
    }

    const groundedCtx = await loadGroundedBusinessContext({
      businessId: biz.id,
      businessName: biz.name,
      categorySlug: biz.category_slug,
    });
    const reply = answerBusinessQuestionDeterministic(question, groundedCtx);
    return NextResponse.json({ reply });
  }

  // 2. BUSINESS EMPLOYEE
  if (activeRole === "business_employee") {
    const emp = ctx.employeeAssignments.find((a) => a.status === "active");
    if (!emp) {
      return NextResponse.json({
        reply: {
          answer: "No active employee assignment found.",
          highlights: [],
          suggestedAction: null,
          suggestedHref: null,
        },
      });
    }

    const perms = {
      can_bill: Boolean(emp.permissions?.can_bill),
      can_scan_qr: Boolean(emp.permissions?.can_scan_qr),
      can_register_customers: Boolean(emp.permissions?.can_register_customers),
      can_manage_appointments: Boolean(emp.permissions?.can_manage_appointments),
      can_manage_inventory: Boolean(emp.permissions?.can_manage_inventory),
      can_view_cost_price: Boolean(emp.permissions?.can_view_cost_price),
      can_view_reports: Boolean(emp.permissions?.can_view_reports),
    };

    if (structuredProduct || parseInventoryInsertCommand(question).isInsertIntent) {
      if (!perms.can_manage_inventory) {
        return NextResponse.json({
          reply: {
            answer:
              "You do not have Inventory Management permission to insert products. Ask the Business Owner to enable `can_manage_inventory`.",
            highlights: [],
            suggestedAction: "Go to Employee Workspace",
            suggestedHref: "/employee",
          },
        });
      }

      if (structuredProduct) {
        const res = await insertInventoryProductForBusiness({
          businessId: emp.business_id,
          actorUserId: ctx.userId,
          product: {
            ...structuredProduct,
            expiryDate: structuredProduct.expiryDate ?? null,
          },
        });
        if (!res.ok) {
          return NextResponse.json({ error: res.error }, { status: 400 });
        }
        return NextResponse.json({
          mutated: true,
          reply: {
            answer: `Added "${structuredProduct.name}" (Qty: ${structuredProduct.qty}) to ${emp.business_name} stock.`,
            highlights: [
              `Selling Price: ₹${structuredProduct.sellingPrice} | MRP: ₹${structuredProduct.mrp}`,
            ],
            suggestedAction: "Open Stock & Expiry",
            suggestedHref: "/employee/inventory",
          },
        });
      }

      const parsedCmd = parseInventoryInsertCommand(question);
      if (parsedCmd.isInsertIntent && !parsedCmd.ok) {
        return NextResponse.json({
          showQuickInsertForm: true,
          reply: {
            answer: parsedCmd.hint,
            highlights: [],
            suggestedAction: "Open Stock & Expiry",
            suggestedHref: "/employee/inventory",
          },
        });
      }
      if (parsedCmd.isInsertIntent && parsedCmd.ok) {
        const res = await insertInventoryProductForBusiness({
          businessId: emp.business_id,
          actorUserId: ctx.userId,
          product: parsedCmd.product,
        });
        if (!res.ok) {
          return NextResponse.json({ error: res.error }, { status: 400 });
        }
        return NextResponse.json({
          mutated: true,
          reply: {
            answer: `Added "${parsedCmd.product.name}" (Qty: ${parsedCmd.product.qty}) to ${emp.business_name} stock.`,
            highlights: [
              `Selling Price: ₹${parsedCmd.product.sellingPrice} | MRP: ₹${parsedCmd.product.mrp}`,
            ],
            suggestedAction: "Open Stock & Expiry",
            suggestedHref: "/employee/inventory",
          },
        });
      }
    }

    const grounded = await loadGroundedBusinessContext({
      businessId: emp.business_id,
      businessName: emp.business_name,
      categorySlug: emp.category_slug,
    });

    if (
      perms.can_view_reports &&
      /(profit|margin|expense|spend|revenue|top product)/.test(question.toLowerCase())
    ) {
      const reply = answerBusinessQuestionDeterministic(question, grounded);
      return NextResponse.json({ reply });
    }

    const { count: billsCount } = await admin
      .from("sales")
      .select("id", { count: "exact", head: true })
      .eq("business_id", emp.business_id);

    const reply = answerEmployeeCopilot(question, {
      employeeName: ctx.fullName,
      businessName: emp.business_name,
      permissions: perms,
      lowStockNames: grounded.lowStockItems.map((i) => i.productName),
      expiringSoonNames: grounded.expiringSoonItems.map((i) => i.productName),
      recentBillsCount: billsCount ?? 0,
    });

    return NextResponse.json({ reply });
  }

  // 3. CUSTOMER
  if (activeRole === "customer") {
    const { data: custRow } = await admin
      .from("customers")
      .select("normalized_phone")
      .eq("id", ctx.userId)
      .maybeSingle();

    const phone = custRow?.normalized_phone ?? ctx.phoneE164 ?? null;

    const { data: links } = await admin
      .from("customer_business_links")
      .select("id, business_id, total_spent, businesses(name)")
      .eq("customer_user_id", ctx.userId);

    const bizIds = (links ?? []).map((l) => l.business_id);
    const linkIds = (links ?? []).map((l) => l.id);

    const [progsRes, cardsRes, rewardsRes, couponsRes, notifsRes, salesRes] =
      await Promise.all([
        bizIds.length
          ? admin
              .from("loyalty_programs")
              .select("*")
              .in("business_id", bizIds)
              .eq("is_active", true)
          : Promise.resolve({ data: [] }),
        linkIds.length
          ? admin
              .from("loyalty_cards")
              .select("*")
              .in("customer_link_id", linkIds)
          : Promise.resolve({ data: [] }),
        linkIds.length
          ? admin
              .from("rewards")
              .select("card_id, title")
              .in("customer_link_id", linkIds)
              .eq("status", "available")
          : Promise.resolve({ data: [] }),
        bizIds.length
          ? admin
              .from("coupons")
              .select("*")
              .in("business_id", bizIds)
              .eq("is_active", true)
          : Promise.resolve({ data: [] }),
        linkIds.length
          ? admin
              .from("notifications")
              .select("title, is_read")
              .in("customer_link_id", linkIds)
              .order("created_at", { ascending: false })
              .limit(10)
          : Promise.resolve({ data: [] }),
        phone
          ? admin
              .from("sales")
              .select("total_amount, discount_amount")
              .eq("customer_phone_e164", phone)
          : Promise.resolve({ data: [] }),
      ]);

    const bizNameMap = new Map<string, string>();
    for (const l of links ?? []) {
      const b = Array.isArray(l.businesses) ? l.businesses[0] : l.businesses;
      bizNameMap.set(l.business_id, b?.name ?? "LocalLoop Shop");
    }

    const progById = new Map((progsRes.data ?? []).map((p) => [p.id, p]));
    const rewardsByCard = new Map<string, string[]>();
    for (const r of rewardsRes.data ?? []) {
      const arr = rewardsByCard.get(r.card_id) ?? [];
      arr.push(r.title);
      rewardsByCard.set(r.card_id, arr);
    }

    const cards = (cardsRes.data ?? []).map((c) => {
      const prog = progById.get(c.program_id);
      const targetValue = prog
        ? prog.program_type === "visit_based"
          ? Number(prog.visits_required)
          : prog.program_type === "points_based"
            ? Number(prog.points_to_redeem)
            : Number(prog.spend_milestone_amount)
        : 10;
      const currentValue = prog
        ? prog.program_type === "visit_based"
          ? Number(c.current_visits)
          : Number(c.points_balance)
        : Number(c.points_balance);

      return {
        businessName: bizNameMap.get(c.business_id) ?? "LocalLoop Shop",
        programName: prog?.name ?? "Loyalty Rewards",
        programType: prog?.program_type ?? "points_based",
        currentValue,
        targetValue,
        rewardTitle: prog?.reward_title ?? "Reward Voucher",
        cardCode: c.card_code,
        availableRewards: rewardsByCard.get(c.id) ?? [],
      };
    });

    const coupons = (couponsRes.data ?? []).map((cp) => ({
      businessName: bizNameMap.get(cp.business_id) ?? "LocalLoop Shop",
      code: cp.code,
      title: cp.title,
      discountLabel:
        cp.discount_type === "percentage"
          ? `${Number(cp.discount_value)}% off`
          : `₹${Number(cp.discount_value)} off`,
      minOrderAmount: Number(cp.min_order_amount) || 0,
    }));

    const bills = salesRes.data ?? [];
    const totalSpent = bills.reduce(
      (s, row) => s + (Number(row.total_amount) || 0),
      0
    );
    const totalSavings = bills.reduce(
      (s, row) => s + (Number(row.discount_amount) || 0),
      0
    );
    const notifs = notifsRes.data ?? [];

    const reply = answerCustomerCopilot(question, {
      customerName: ctx.fullName,
      phone,
      totalSpent: Math.round(totalSpent * 100) / 100,
      totalSavings: Math.round(totalSavings * 100) / 100,
      billsCount: bills.length,
      cards,
      coupons,
      unreadNotificationsCount: notifs.filter((n) => !n.is_read).length,
      latestNotificationTitle: notifs[0]?.title ?? null,
    });

    return NextResponse.json({ reply });
  }

  // 4. SUPER ADMIN
  const [bizRes, custRes, salesRes, ticketsRes, subsRes] = await Promise.all([
    admin.from("businesses").select("id, name, city, approval_status"),
    admin.from("customers").select("id", { count: "exact", head: true }),
    admin.from("sales").select("total_amount, status"),
    admin
      .from("support_tickets")
      .select("subject, status")
      .in("status", ["open", "in_review"]),
    admin
      .from("subscriptions")
      .select("status, amount_inr, billing_cycle")
      .eq("status", "active"),
  ]);

  const bizRows = bizRes.data ?? [];
  const pending = bizRows
    .filter((b) => b.approval_status === "pending")
    .map((b) => ({ name: b.name, city: b.city }));

  const gmv = (salesRes.data ?? [])
    .filter((s) => s.status !== "void" && s.status !== "refunded")
    .reduce((sum, s) => sum + (Number(s.total_amount) || 0), 0);

  const mrr = (subsRes.error ? [] : subsRes.data ?? []).reduce(
    (sum, s) =>
      sum +
      (s.billing_cycle === "yearly"
        ? (Number(s.amount_inr) || 0) / 12
        : Number(s.amount_inr) || 0),
    0
  );

  const tickets = ticketsRes.error ? [] : ticketsRes.data ?? [];
  const reply = answerAdminCopilot(question, {
    totalBusinesses: bizRows.length,
    approvedBusinesses: bizRows.filter((b) => b.approval_status === "approved")
      .length,
    pendingBusinesses: pending,
    totalCustomers: custRes.count ?? 0,
    businessGmvProcessed: Math.round(gmv * 100) / 100,
    platformMrr: Math.round(mrr * 100) / 100,
    openTicketsCount: tickets.length,
    openTicketSubjects: tickets.map((t) => t.subject),
  });

  return NextResponse.json({ reply });
}
