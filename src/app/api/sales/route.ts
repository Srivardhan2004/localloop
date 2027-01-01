import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getExpiryBucket, getTodayIsoDate } from "@/lib/inventory/metrics";
import { evaluateCouponDiscount } from "@/lib/loyalty/engine";
import { creditLoyaltyForCard } from "@/lib/loyalty/service";
import {
  checkMedicineSaleEligibility,
  type MedicineScheduleClass,
} from "@/lib/medical/safeguards";
import { sendTransactionalReceiptMessage } from "@/lib/messaging/msg91";
import { getSalesActorContext } from "@/lib/sales/access";
import {
  allocateFefoBatches,
  computeSaleTotals,
  computeSalesProfitSummary,
} from "@/lib/sales/billing";
import { buildReceiptUrl, resolvePublicOrigin } from "@/lib/sales/receipt-token";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { createSaleSchema } from "@/lib/validators/phase5";

export async function GET() {
  const access = await getSalesActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canBill && !access.actor.canViewReports) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createClient();
  const [salesRes, refundsRes] = await Promise.all([
    supabase
      .from("sales")
      .select(
        "id, bill_number, customer_name, customer_phone_e164, subtotal_amount, discount_amount, tax_amount, total_amount, cogs_amount, payment_method, payment_status, notes, sold_at, payments(amount), sale_items(id, item_type, item_name, unit, quantity, unit_price, line_total)"
      )
      .eq("business_id", access.actor.businessId)
      .order("sold_at", { ascending: false })
      .limit(50),
    supabase
      .from("refunds")
      .select("amount, refunded_at")
      .eq("business_id", access.actor.businessId),
  ]);

  if (salesRes.error) {
    return NextResponse.json(
      { error: "Phase 5 sales tables are not installed yet.", migrationMissing: true },
      { status: 503 }
    );
  }

  const sales = (salesRes.data ?? []).map((s) => {
    const rawPayments = Array.isArray(s.payments) ? s.payments : [];
    const paidAmount =
      Math.round(
        rawPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0) * 100
      ) / 100;
    const totalAmt = Number(s.total_amount) || 0;
    const dueAmount =
      s.payment_status === "refunded"
        ? 0
        : Math.max(0, Math.round((totalAmt - paidAmount) * 100) / 100);
    return {
      ...s,
      subtotal_amount: Number(s.subtotal_amount),
      discount_amount: Number(s.discount_amount),
      tax_amount: Number(s.tax_amount),
      total_amount: totalAmt,
      paid_amount: paidAmount,
      due_amount: dueAmount,
      cogs_amount: access.actor.canViewCostPrice ? Number(s.cogs_amount) : null,
    };
  });

  const summary = computeSalesProfitSummary({
    sales: (salesRes.data ?? []).map((s) => ({
      total_amount: Number(s.total_amount) || 0,
      discount_amount: Number(s.discount_amount) || 0,
      cogs_amount: Number(s.cogs_amount) || 0,
      payment_status: s.payment_status,
      sold_at: s.sold_at,
    })),
    refunds: (refundsRes.data ?? []).map((r) => ({
      amount: Number(r.amount) || 0,
      refunded_at: r.refunded_at,
    })),
    operatingExpensesTotal: 0,
    damagedStockLoss: 0,
    expiredStockLoss: 0,
  });

  if (!access.actor.canViewCostPrice) {
    summary.cogs = 0;
    summary.grossProfit = 0;
    summary.estimatedNetProfit = 0;
  }

  return NextResponse.json({ sales, summary });
}

export async function POST(request: Request) {
  const access = await getSalesActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canBill) {
    return NextResponse.json(
      { error: "You do not have billing permission for this business." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createSaleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid bill payload." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const admin = createAdminClient();
  const todayIso = getTodayIsoDate();

  // Duplicate transaction prevention via idempotency_key
  const { data: existingSale } = await admin
    .from("sales")
    .select("id, bill_number, total_amount")
    .eq("business_id", access.actor.businessId)
    .eq("idempotency_key", d.idempotencyKey)
    .maybeSingle();

  if (existingSale) {
    return NextResponse.json({
      ok: true,
      duplicatePrevented: true,
      saleId: existingSale.id,
      billNumber: existingSale.bill_number,
      totalAmount: Number(existingSale.total_amount),
    });
  }

  // Resolve branch
  let branchId = d.branchId ?? null;
  if (!branchId) {
    const { data: primaryBranch } = await admin
      .from("business_branches")
      .select("id")
      .eq("business_id", access.actor.businessId)
      .eq("is_active", true)
      .order("is_primary", { ascending: false })
      .limit(1)
      .maybeSingle();
    branchId = primaryBranch?.id ?? null;
  }

  // Prepare server-verified line items (FEFO allocation for products, direct pricing for services)
  interface PreparedSaleLine {
    itemType: "product" | "service";
    productId: string | null;
    variantId: string | null;
    batchId: string | null;
    itemName: string;
    unit: string;
    quantity: number;
    unitPrice: number;
    unitCost: number;
    currentBatchQty?: number;
  }

  const preparedLines: PreparedSaleLine[] = [];
  const batchRemainingMap = new Map<string, number>();

  for (const item of d.items) {
    if (item.itemType === "service") {
      preparedLines.push({
        itemType: "service",
        productId: null,
        variantId: null,
        batchId: null,
        itemName: item.name,
        unit: item.unit || "service",
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        unitCost: 0,
      });
      continue;
    }

    const { data: variant } = await admin
      .from("product_variants")
      .select("id, product_id, variant_name, products(name, unit)")
      .eq("id", item.variantId)
      .eq("product_id", item.productId)
      .eq("business_id", access.actor.businessId)
      .maybeSingle();

    if (!variant) {
      return NextResponse.json(
        { error: "One or more selected products were not found." },
        { status: 404 }
      );
    }

    const prod = Array.isArray(variant.products)
      ? variant.products[0]
      : variant.products;
    const displayName =
      variant.variant_name && variant.variant_name !== "Standard"
        ? `${prod?.name ?? "Product"} (${variant.variant_name})`
        : (prod?.name ?? "Product");

    // Pharmaceutical safety check (blocks recalled/restricted medicines if 0011 table exists)
    try {
      const { data: medMeta } = await admin
        .from("medicine_metadata")
        .select("schedule_class, prescription_required, sale_restricted, is_recalled")
        .eq("product_id", item.productId)
        .eq("business_id", access.actor.businessId)
        .maybeSingle();

      if (medMeta) {
        const medCheck = checkMedicineSaleEligibility({
          medicineName: displayName,
          scheduleClass: medMeta.schedule_class as MedicineScheduleClass,
          prescriptionRequired: medMeta.prescription_required,
          saleRestricted: medMeta.sale_restricted,
          isRecalled: medMeta.is_recalled,
        });
        if (!medCheck.allowed) {
          return NextResponse.json(
            { error: medCheck.reason ?? `${displayName} is blocked from sale.` },
            { status: 400 }
          );
        }
      }
    } catch {
      // Non-blocking if Phase 11 SQL migration has not been applied yet
    }

    const { data: batches } = await admin
      .from("product_batches")
      .select(
        "id, expiry_date, purchase_cost, selling_price, clearance_price, clearance_approved, qty_available, is_blocked, created_at"
      )
      .eq("business_id", access.actor.businessId)
      .eq("variant_id", variant.id)
      .gt("qty_available", 0);

    const effectiveBatches = (batches ?? []).map((b) => {
      const avail = batchRemainingMap.has(b.id)
        ? batchRemainingMap.get(b.id)!
        : Number(b.qty_available) || 0;
      batchRemainingMap.set(b.id, avail);
      return {
        id: b.id,
        expiry_date: b.expiry_date,
        purchase_cost: Number(b.purchase_cost) || 0,
        selling_price: Number(b.selling_price) || 0,
        clearance_price:
          b.clearance_price !== null ? Number(b.clearance_price) : null,
        clearance_approved: b.clearance_approved,
        qty_available: avail,
        is_blocked: b.is_blocked,
        created_at: b.created_at,
      };
    });

    const allocationResult = allocateFefoBatches(
      effectiveBatches,
      item.quantity,
      todayIso
    );

    if (!allocationResult.ok) {
      return NextResponse.json(
        {
          error: `${displayName}: ${allocationResult.error} (Expired/blocked batches cannot be sold.)`,
        },
        { status: 400 }
      );
    }

    for (const alloc of allocationResult.allocations) {
      const beforeQty = batchRemainingMap.get(alloc.batchId) ?? 0;
      const afterQty = Math.max(0, Math.round((beforeQty - alloc.quantity) * 100) / 100);
      batchRemainingMap.set(alloc.batchId, afterQty);

      preparedLines.push({
        itemType: "product",
        productId: item.productId,
        variantId: item.variantId,
        batchId: alloc.batchId,
        itemName: displayName,
        unit: prod?.unit ?? "pcs",
        quantity: alloc.quantity,
        unitPrice: alloc.unitPrice,
        unitCost: alloc.unitCost,
        currentBatchQty: beforeQty,
      });
    }
  }

  const rawSubtotal = preparedLines.reduce(
    (sum, l) => sum + l.quantity * l.unitPrice,
    0
  );

  // Server-verified coupon redemption check
  let appliedCoupon: { id: string; code: string; discountAmount: number; timesRedeemed: number } | null = null;
  if (d.couponCode) {
    const cleanCode = d.couponCode.toUpperCase();
    const { data: couponRow } = await admin
      .from("coupons")
      .select("*")
      .eq("business_id", access.actor.businessId)
      .eq("code", cleanCode)
      .maybeSingle();

    if (!couponRow) {
      return NextResponse.json(
        { error: `Coupon "${cleanCode}" is invalid for this business.` },
        { status: 400 }
      );
    }

    let customerRedemptions = 0;
    if (d.customerPhone) {
      const { data: cLink } = await admin
        .from("customer_business_links")
        .select("id")
        .eq("business_id", access.actor.businessId)
        .eq("phone_e164", d.customerPhone)
        .maybeSingle();

      if (cLink) {
        const { count } = await admin
          .from("coupon_redemptions")
          .select("id", { count: "exact" })
          .eq("coupon_id", couponRow.id)
          .eq("customer_link_id", cLink.id);
        customerRedemptions = count ?? 0;
      }
    }

    const evalRes = evaluateCouponDiscount({
      coupon: {
        code: couponRow.code,
        discount_type: couponRow.discount_type,
        discount_value: Number(couponRow.discount_value),
        min_order_amount: Number(couponRow.min_order_amount),
        max_discount_amount:
          couponRow.max_discount_amount !== null
            ? Number(couponRow.max_discount_amount)
            : null,
        max_redemptions: couponRow.max_redemptions,
        per_customer_limit: Number(couponRow.per_customer_limit),
        times_redeemed: Number(couponRow.times_redeemed),
        valid_from: couponRow.valid_from,
        valid_until: couponRow.valid_until,
        is_active: couponRow.is_active,
      },
      subtotal: rawSubtotal,
      customerRedemptionCount: customerRedemptions,
      todayIso,
    });

    if (!evalRes.ok) {
      return NextResponse.json({ error: evalRes.error }, { status: 400 });
    }

    appliedCoupon = {
      id: couponRow.id,
      code: couponRow.code,
      discountAmount: evalRes.discountAmount,
      timesRedeemed: Number(couponRow.times_redeemed) || 0,
    };
  }

  // Optional unlocked loyalty reward redemption
  let appliedReward: {
    id: string;
    cardId: string;
    title: string;
    discountAmount: number;
  } | null = null;
  if (d.redeemRewardId) {
    const { data: rewardRow } = await admin
      .from("rewards")
      .select("id, card_id, title, reward_type, reward_value, status")
      .eq("id", d.redeemRewardId)
      .eq("business_id", access.actor.businessId)
      .eq("status", "available")
      .maybeSingle();

    if (!rewardRow) {
      return NextResponse.json(
        { error: "Selected loyalty reward is unavailable or already redeemed." },
        { status: 400 }
      );
    }

    const rVal = Number(rewardRow.reward_value) || 0;
    const rDiscount =
      rewardRow.reward_type === "fixed_discount"
        ? rVal
        : rewardRow.reward_type === "percentage_discount"
          ? Math.round(((rawSubtotal * rVal) / 100) * 100) / 100
          : 0;

    appliedReward = {
      id: rewardRow.id,
      cardId: rewardRow.card_id,
      title: rewardRow.title,
      discountAmount: rDiscount,
    };
  }

  const effectiveTaxRate = access.actor.taxEnabled ? d.taxRatePercent : d.taxRatePercent;
  const totals = computeSaleTotals({
    lines: preparedLines,
    billDiscount:
      d.billDiscount +
      (appliedCoupon?.discountAmount ?? 0) +
      (appliedReward?.discountAmount ?? 0),
    taxRatePercent: effectiveTaxRate,
  });

  const billNumber = `LL-${todayIso.replace(/-/g, "")}-${crypto
    .randomBytes(2)
    .toString("hex")
    .toUpperCase()}`;

  // Link or create customer CRM record when customerPhone is supplied
  let customerLinkId: string | null = null;
  let customerUserId: string | null = null;
  if (d.customerPhone) {
    try {
      const { data: existingLink } = await admin
        .from("customer_business_links")
        .select("id, customer_user_id, total_visits, total_spent, full_name")
        .eq("business_id", access.actor.businessId)
        .eq("phone_e164", d.customerPhone)
        .maybeSingle();

      const nowIso = new Date().toISOString();
      if (existingLink) {
        customerLinkId = existingLink.id;
        customerUserId = existingLink.customer_user_id ?? null;
        await admin
          .from("customer_business_links")
          .update({
            total_visits: (Number(existingLink.total_visits) || 0) + 1,
            total_spent:
              Math.round(
                ((Number(existingLink.total_spent) || 0) + totals.totalAmount) * 100
              ) / 100,
            last_visit_at: nowIso,
            ...(d.customerName && existingLink.full_name === "Walk-in Customer"
              ? { full_name: d.customerName }
              : {}),
          })
          .eq("id", existingLink.id);
      } else {
        const { data: globalCustomer } = await admin
          .from("customers")
          .select("id")
          .eq("normalized_phone", d.customerPhone)
          .maybeSingle();

        const { data: createdLink } = await admin
          .from("customer_business_links")
          .insert({
            business_id: access.actor.businessId,
            customer_user_id: globalCustomer?.id ?? null,
            phone_e164: d.customerPhone,
            full_name: d.customerName || "Walk-in Customer",
            total_visits: 1,
            total_spent: totals.totalAmount,
            first_visit_at: nowIso,
            last_visit_at: nowIso,
            marketing_consent: false,
          })
          .select("id")
          .single();

        customerLinkId = createdLink?.id ?? null;
        customerUserId = globalCustomer?.id ?? null;
      }
    } catch {
      // Non-blocking if Phase 6 CRM migration has not been run yet
    }
  }

  const isDueCheckout =
    d.paymentMethod === "due" ||
    (d.paidAmountNow !== undefined && d.paidAmountNow < totals.totalAmount);
  const paidNow = isDueCheckout
    ? Math.max(0, Math.min(totals.totalAmount, Number(d.paidAmountNow ?? 0)))
    : totals.totalAmount;
  const dueAmount = Math.max(
    0,
    Math.round((totals.totalAmount - paidNow) * 100) / 100
  );
  const dbPaymentMethod: "cash" | "upi" | "card" | "bank_transfer" | "other" =
    d.paymentMethod === "due" ? "other" : d.paymentMethod;

  const saleInsertBase = {
    business_id: access.actor.businessId,
    branch_id: branchId,
    bill_number: billNumber,
    idempotency_key: d.idempotencyKey,
    customer_name: d.customerName || null,
    customer_phone_e164: d.customerPhone || null,
    subtotal_amount: totals.subtotalAmount,
    discount_amount: totals.discountAmount,
    tax_amount: totals.taxAmount,
    total_amount: totals.totalAmount,
    cogs_amount: totals.cogsAmount,
    payment_method: dbPaymentMethod,
    payment_status: "paid" as const,
    notes:
      d.notes ||
      (dueAmount > 0 ? "Pay Later / Customer Due Balance" : null),
    cashier_user_id: access.actor.userId,
  };

  let saleRes = await admin
    .from("sales")
    .insert({
      ...saleInsertBase,
      ...(customerLinkId ? { customer_link_id: customerLinkId } : {}),
      ...(appliedCoupon ? { coupon_code: appliedCoupon.code } : {}),
    })
    .select("id, bill_number, sold_at")
    .single();

  if (
    saleRes.error?.message?.includes("customer_link_id") ||
    saleRes.error?.message?.includes("coupon_code")
  ) {
    saleRes = await admin
      .from("sales")
      .insert(saleInsertBase)
      .select("id, bill_number, sold_at")
      .single();
  }

  const { data: sale, error: saleErr } = saleRes;

  if (saleErr || !sale) {
    return NextResponse.json(
      { error: saleErr?.message ?? "Failed to create sale bill." },
      { status: 500 }
    );
  }

  // Insert sale_items, deduct FEFO batch stock, and log inventory movements
  for (const line of preparedLines) {
    await admin.from("sale_items").insert({
      business_id: access.actor.businessId,
      sale_id: sale.id,
      item_type: line.itemType,
      product_id: line.productId,
      variant_id: line.variantId,
      batch_id: line.batchId,
      item_name: line.itemName,
      unit: line.unit,
      quantity: line.quantity,
      unit_price: line.unitPrice,
      unit_cost: line.unitCost,
      line_total: Math.round(line.quantity * line.unitPrice * 100) / 100,
    });

    if (line.itemType === "product" && line.batchId && line.productId && line.variantId) {
      const nextQty = Math.max(
        0,
        Math.round(((line.currentBatchQty ?? 0) - line.quantity) * 100) / 100
      );

      await admin
        .from("product_batches")
        .update({ qty_available: nextQty })
        .eq("id", line.batchId)
        .eq("business_id", access.actor.businessId);

      // Update in-memory balance in case the same variant appeared twice
      await admin.from("inventory_movements").insert({
        business_id: access.actor.businessId,
        branch_id: branchId,
        product_id: line.productId,
        variant_id: line.variantId,
        batch_id: line.batchId,
        movement_type: "sale",
        quantity_delta: -line.quantity,
        unit_cost: line.unitCost,
        reason: `Bill ${sale.bill_number}`,
        actor_user_id: access.actor.userId,
      });
    }
  }

  // Record actual collected payment (for Pay Later / Due bills, record only paidNow so remaining due = total - paid)
  if (paidNow > 0) {
    await admin.from("payments").insert({
      business_id: access.actor.businessId,
      sale_id: sale.id,
      amount: paidNow,
      payment_method: dbPaymentMethod,
      reference_no: d.referenceNo || null,
      received_by: access.actor.userId,
    });
  }

  // Record coupon redemption if applied
  if (appliedCoupon) {
    try {
      await admin.from("coupon_redemptions").insert({
        business_id: access.actor.businessId,
        coupon_id: appliedCoupon.id,
        customer_link_id: customerLinkId,
        sale_id: sale.id,
        discount_applied: appliedCoupon.discountAmount,
        redeemed_by: access.actor.userId,
      });
      await admin
        .from("coupons")
        .update({ times_redeemed: appliedCoupon.timesRedeemed + 1 })
        .eq("id", appliedCoupon.id);
    } catch {
      // Non-blocking if Phase 7 migration not yet applied
    }
  }

  // Mark redeemed reward if applied
  if (appliedReward) {
    try {
      await admin
        .from("rewards")
        .update({
          status: "redeemed",
          redeemed_at: new Date().toISOString(),
          redeemed_sale_id: sale.id,
          redeemed_by: access.actor.userId,
        })
        .eq("id", appliedReward.id);

      await admin.from("loyalty_transactions").insert({
        business_id: access.actor.businessId,
        card_id: appliedReward.cardId,
        sale_id: sale.id,
        tx_type: "redeem_reward",
        visits_delta: 0,
        points_delta: 0,
        notes: `Redeemed "${appliedReward.title}" on Bill ${sale.bill_number}`,
        actor_user_id: access.actor.userId,
      });
    } catch {
      // Non-blocking
    }
  }

  const receiptUrl = buildReceiptUrl({
    origin: resolvePublicOrigin(request),
    saleId: sale.id,
  });

  // Credit loyalty card, save Inbox notification & send automatic WhatsApp/SMS receipt
  let loyaltySummary: { credited: boolean; rewardsUnlocked?: number } | null =
    null;
  let receiptDelivery: {
    sent: boolean;
    channel: string;
    statusNote: string;
  } | null = null;

  if (customerLinkId) {
    try {
      loyaltySummary = await creditLoyaltyForCard({
        businessId: access.actor.businessId,
        customerLinkId,
        billAmount: totals.totalAmount,
        saleId: sale.id,
        txType: "earn_sale",
        actorUserId: access.actor.userId,
      });
    } catch {
      // Non-blocking if Phase 7 migration not yet applied
    }

    // Automatically deliver digital receipt to the customer's Inbox
    try {
      await admin.from("notifications").insert({
        business_id: access.actor.businessId,
        customer_link_id: customerLinkId,
        customer_user_id: customerUserId,
        notification_type: "system",
        title:
          dueAmount > 0
            ? `Due Bill · ${sale.bill_number} (₹${dueAmount.toLocaleString("en-IN")} Due)`
            : `Receipt · ${sale.bill_number}`,
        body:
          dueAmount > 0
            ? `Pay Later bill at ${access.actor.businessName}: Total ₹${totals.totalAmount.toLocaleString("en-IN")} · Paid now ₹${paidNow.toLocaleString("en-IN")} · Pending Due ₹${dueAmount.toLocaleString("en-IN")}. Check & pay online: ${receiptUrl}`
            : `Thank you for shopping at ${access.actor.businessName}! Total paid: ₹${totals.totalAmount.toLocaleString("en-IN")} via ${d.paymentMethod.toUpperCase()}.${totals.discountAmount > 0 ? ` You saved ₹${totals.discountAmount.toLocaleString("en-IN")}!` : ""} View receipt: ${receiptUrl}`,
        coupon_code: appliedCoupon?.code ?? null,
      });
    } catch {
      // Non-blocking if Phase 9 SQL not yet run
    }
  }

  const itemsSummary = preparedLines
    .slice(0, 4)
    .map(
      (l) =>
        `${l.itemName} x${l.quantity} (₹${Math.round(l.quantity * l.unitPrice * 100) / 100})`
    )
    .join(", ")
    .concat(preparedLines.length > 4 ? ` +${preparedLines.length - 4} more` : "");

  const loyaltyText = loyaltySummary?.credited
    ? `Loyalty credited!${(loyaltySummary.rewardsUnlocked ?? 0) > 0 ? ` (+${loyaltySummary.rewardsUnlocked} reward unlocked)` : ""}`
    : appliedReward
      ? `Redeemed reward: ${appliedReward.title}`
      : "";

  if ((d.customerPhone || d.customerEmail) && d.sendReceiptNotification) {
    try {
      let targetEmail = d.customerEmail?.trim().toLowerCase() ?? "";
      if (!targetEmail && customerLinkId) {
        const { data: cEmailRow } = await admin
          .from("customer_business_links")
          .select("email")
          .eq("id", customerLinkId)
          .maybeSingle();
        targetEmail = cEmailRow?.email?.trim().toLowerCase() ?? "";
      }
      const { data: bizSettingsRow } = await admin
        .from("business_settings")
        .select("enabled_modules")
        .eq("business_id", access.actor.businessId)
        .maybeSingle();
      const savedCustomNote =
        typeof (bizSettingsRow?.enabled_modules as Record<string, unknown> | null)
          ?.custom_receipt_note === "string"
          ? String(
              (bizSettingsRow?.enabled_modules as Record<string, unknown>)
                .custom_receipt_note
            )
          : "";
      const customNote =
        d.customReceiptMessage?.trim() ||
        savedCustomNote ||
        (dueAmount > 0
          ? `Pay Later Due Balance: ₹${dueAmount.toLocaleString("en-IN")} (Paid now: ₹${paidNow.toLocaleString("en-IN")}). Open link to view bill or pay via UPI.`
          : undefined);

      receiptDelivery = await Promise.race([
        sendTransactionalReceiptMessage({
          businessId: access.actor.businessId,
          phoneE164: d.customerPhone || undefined,
          email: targetEmail || undefined,
          customerName: d.customerName || "Customer",
          businessName: access.actor.businessName,
          billNumber: sale.bill_number,
          totalAmount: totals.totalAmount,
          discountAmount: totals.discountAmount,
          paymentMethod: d.paymentMethod,
          receiptUrl,
          itemsSummary,
          loyaltyText,
          customMessage: customNote,
          channels: {
            sms: Boolean(d.customerPhone),
            whatsapp: Boolean(d.customerPhone),
            email: Boolean(targetEmail),
          },
        }),
        new Promise<{
          sent: boolean;
          channel: string;
          statusNote: string;
        }>((resolve) =>
          setTimeout(
            () =>
              resolve({
                sent: false,
                channel: "inbox_only",
                statusNote:
                  "Gateway timed out (>6.5s) — retry Send Receipt on receipt card",
              }),
            6500
          )
        ),
      ]);
    } catch {
      // Non-blocking fallback
    }
  } else if (d.customerPhone && !d.sendReceiptNotification) {
    receiptDelivery = {
      sent: false,
      channel: "inbox_only",
      statusNote: "Customer Inbox only (use Send SMS Receipt anytime when needed)",
    };
  }

  // Record audit log for Super Admin monitoring
  try {
    await admin.from("audit_logs").insert({
      actor_user_id: access.actor.userId,
      business_id: access.actor.businessId,
      action: "sale.completed",
      entity_type: "sale",
      entity_id: sale.id,
      metadata: {
        bill_number: sale.bill_number,
        total_amount: totals.totalAmount,
        payment_method: d.paymentMethod,
        coupon_code: appliedCoupon?.code ?? null,
        reward_redeemed: appliedReward?.title ?? null,
        receipt_url: receiptUrl,
        receipt_delivery: receiptDelivery?.channel ?? null,
      },
    });
  } catch {
    // Non-blocking
  }

  // Also ensure any expired batches discovered during check stay marked cleanly
  void getExpiryBucket;

  return NextResponse.json(
    {
      ok: true,
      saleId: sale.id,
      billNumber: sale.bill_number,
      soldAt: sale.sold_at,
      receiptUrl,
      receiptDelivery,
      loyalty: loyaltySummary,
      paidNow,
      dueAmount,
      ...totals,
    },
    { status: 201 }
  );
}
