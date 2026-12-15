import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import {
  computePlatformSubscriptionMetrics,
  computeSubscriptionAmountInr,
  DEFAULT_SUBSCRIPTION_PLANS,
  verifyRazorpayPaymentSignature,
} from "@/lib/billing/subscriptions";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  adminAssignSubscriptionSchema,
  adminUpdatePlanSchema,
  cancelSubscriptionSchema,
  createRazorpayOrderSchema,
  verifyRazorpayPaymentSchema,
} from "@/lib/validators/phase13";

export async function GET() {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const isAdmin = hasRequiredRole(ctx.roles, "super_admin");
  const isOwner = hasRequiredRole(ctx.roles, "business_owner");

  if (!isAdmin && !isOwner) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const admin = createAdminClient();
  const business = ctx.ownedBusinesses[0] ?? null;

  if (isOwner && !isAdmin && !business) {
    return NextResponse.json({ error: "Business not found." }, { status: 404 });
  }

  const razorpayConfigured = Boolean(
    process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
  );

  const [plansRes, subsRes, invRes, bizListRes] = await Promise.all([
    admin
      .from("subscription_plans")
      .select("*")
      .order("monthly_price_inr", { ascending: true }),
    isAdmin
      ? admin
          .from("subscriptions")
          .select("*, businesses(name, city, pilot_mode)")
          .order("created_at", { ascending: false })
          .limit(100)
      : admin
          .from("subscriptions")
          .select("*")
          .eq("business_id", business!.id)
          .order("created_at", { ascending: false })
          .limit(20),
    isAdmin
      ? admin
          .from("subscription_invoices")
          .select("*, businesses(name)")
          .order("issued_at", { ascending: false })
          .limit(100)
      : admin
          .from("subscription_invoices")
          .select("*")
          .eq("business_id", business!.id)
          .order("issued_at", { ascending: false })
          .limit(30),
    isAdmin
      ? admin
          .from("businesses")
          .select("id, name, city, pilot_mode, approval_status")
          .order("name", { ascending: true })
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (plansRes.error) {
    return NextResponse.json(
      {
        error:
          "Phase 13 Subscription tables are not installed yet. Run 0013_phase13_subscriptions_razorpay.sql in Supabase SQL Editor.",
        migrationMissing: true,
        plans: DEFAULT_SUBSCRIPTION_PLANS,
        razorpayConfigured,
      },
      { status: 503 }
    );
  }

  const subscriptions = (subsRes.data ?? []).map((s) => ({
    ...s,
    amount_inr: Number(s.amount_inr) || 0,
  }));

  const invoices = (invRes.data ?? []).map((inv) => ({
    ...inv,
    amount_inr: Number(inv.amount_inr) || 0,
  }));

  const metrics = computePlatformSubscriptionMetrics({
    subscriptions,
    invoices,
  });

  return NextResponse.json({
    plans: (plansRes.data ?? []).map((p) => ({
      ...p,
      monthly_price_inr: Number(p.monthly_price_inr) || 0,
    })),
    subscriptions,
    invoices,
    businesses: bizListRes.data ?? [],
    currentBusiness: business,
    metrics,
    razorpayConfigured,
    razorpayKeyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ?? null,
    paidCheckoutEnabled: process.env.ALLOW_PAID_CHECKOUT === "true",
  });
}

export async function POST(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const isAdmin = hasRequiredRole(ctx.roles, "super_admin");
  const isOwner = hasRequiredRole(ctx.roles, "business_owner");

  if (!isAdmin && !isOwner) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const admin = createAdminClient();
  const action = String(body.action ?? "");

  // 1. Super Admin: Update subscription plan pricing/limits
  if (action === "update_plan") {
    if (!isAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const parsed = adminUpdatePlanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid plan update." },
        { status: 400 }
      );
    }
    const d = parsed.data;
    const { data: plan, error } = await admin
      .from("subscription_plans")
      .update({
        name: d.name,
        monthly_price_inr: d.monthlyPriceInr,
        max_branches: d.maxBranches,
        daily_message_limit: d.dailyMessageLimit,
        is_active: d.isActive,
      })
      .eq("code", d.planCode)
      .select("*")
      .maybeSingle();

    if (error || !plan) {
      return NextResponse.json(
        { error: error?.message ?? "Plan not found." },
        { status: error ? 500 : 404 }
      );
    }

    await admin.from("audit_logs").insert({
      actor_user_id: ctx.userId,
      action: "subscription_plan.updated",
      entity_type: "subscription_plan",
      entity_id: plan.id,
      metadata: {
        code: d.planCode,
        monthly_price_inr: d.monthlyPriceInr,
      },
    });

    return NextResponse.json({ plan });
  }

  // 2. Super Admin: Assign Pilot or Active Subscription manually
  if (action === "admin_assign") {
    if (!isAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const parsed = adminAssignSubscriptionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid assignment payload." },
        { status: 400 }
      );
    }
    const d = parsed.data;

    let planId: string | null = null;
    let planName = "Free Pilot";
    let amountInr = 0;

    if (d.planCode !== "pilot") {
      const { data: plan } = await admin
        .from("subscription_plans")
        .select("id, name, monthly_price_inr")
        .eq("code", d.planCode)
        .maybeSingle();
      if (plan) {
        planId = plan.id;
        planName = plan.name;
        amountInr = d.status === "pilot" ? 0 : Number(plan.monthly_price_inr) || 0;
      }
    }

    const now = new Date();
    const endsAt = new Date(
      now.getTime() + d.durationDays * 24 * 60 * 60 * 1000
    ).toISOString();

    const { data: sub, error: subErr } = await admin
      .from("subscriptions")
      .insert({
        business_id: d.businessId,
        plan_id: planId,
        plan_code: d.planCode,
        plan_name: planName,
        amount_inr: amountInr,
        status: d.status,
        billing_cycle: "monthly",
        starts_at: now.toISOString(),
        ends_at: endsAt,
      })
      .select("*")
      .single();

    if (subErr || !sub) {
      return NextResponse.json(
        { error: subErr?.message ?? "Failed to assign subscription." },
        { status: 500 }
      );
    }

    await admin
      .from("businesses")
      .update({ pilot_mode: d.status === "pilot" || d.planCode === "pilot" })
      .eq("id", d.businessId);

    if (d.status === "active" && amountInr > 0) {
      const invNo = `LL-INV-${Date.now().toString(36).toUpperCase()}-${crypto
        .randomBytes(2)
        .toString("hex")
        .toUpperCase()}`;
      await admin.from("subscription_invoices").insert({
        subscription_id: sub.id,
        business_id: d.businessId,
        invoice_number: invNo,
        amount_inr: amountInr,
        status: "paid",
        payment_method: "manual_admin",
        paid_at: now.toISOString(),
      });
    }

    return NextResponse.json({ subscription: sub }, { status: 201 });
  }

  // Remaining actions require business owner
  const business = ctx.ownedBusinesses[0];
  if (!business) {
    return NextResponse.json({ error: "Business not found." }, { status: 404 });
  }

  // 3. Business Owner: Create Razorpay Order (only when paid checkout is enabled & keys set)
  if (action === "create_order") {
    if (process.env.ALLOW_PAID_CHECKOUT !== "true") {
      return NextResponse.json(
        {
          error:
            "LocalLoop is currently in Free Pilot Mode. Paid Razorpay checkout is disabled until enabled by the platform owner.",
        },
        { status: 403 }
      );
    }

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
      return NextResponse.json(
        {
          error:
            "Razorpay API credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the server.",
        },
        { status: 503 }
      );
    }

    const parsed = createRazorpayOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid order request." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const { data: plan } = await admin
      .from("subscription_plans")
      .select("*")
      .eq("code", d.planCode)
      .eq("is_active", true)
      .maybeSingle();

    if (!plan) {
      return NextResponse.json({ error: "Plan not found." }, { status: 404 });
    }

    const amountInr = computeSubscriptionAmountInr(
      Number(plan.monthly_price_inr),
      d.billingCycle
    );
    const amountPaise = Math.round(amountInr * 100);
    const receipt = `ll_${business.id.slice(0, 8)}_${Date.now()}`;

    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt,
        notes: {
          business_id: business.id,
          plan_code: d.planCode,
          billing_cycle: d.billingCycle,
        },
      }),
    });

    if (!rzpRes.ok) {
      const errText = await rzpRes.text();
      return NextResponse.json(
        { error: `Razorpay order creation failed: ${errText}` },
        { status: 502 }
      );
    }

    const order = (await rzpRes.json()) as { id: string; amount: number; currency: string };

    const { data: sub } = await admin
      .from("subscriptions")
      .insert({
        business_id: business.id,
        plan_id: plan.id,
        plan_code: plan.code,
        plan_name: plan.name,
        amount_inr: amountInr,
        status: "pending",
        billing_cycle: d.billingCycle,
        razorpay_order_id: order.id,
      })
      .select("*")
      .single();

    return NextResponse.json({ order, subscription: sub });
  }

  // 4. Business Owner: Verify Razorpay Payment Signature
  if (action === "verify_payment") {
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keySecret) {
      return NextResponse.json(
        { error: "Razorpay secret is not configured." },
        { status: 503 }
      );
    }

    const parsed = verifyRazorpayPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid payment payload." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const validSig = verifyRazorpayPaymentSignature({
      orderId: d.razorpayOrderId,
      paymentId: d.razorpayPaymentId,
      signature: d.razorpaySignature,
      secret: keySecret,
    });

    if (!validSig) {
      return NextResponse.json(
        { error: "Invalid Razorpay payment signature." },
        { status: 400 }
      );
    }

    const now = new Date();
    const days = d.billingCycle === "yearly" ? 365 : 30;
    const endsAt = new Date(
      now.getTime() + days * 24 * 60 * 60 * 1000
    ).toISOString();

    const { data: sub } = await admin
      .from("subscriptions")
      .update({
        status: "active",
        razorpay_payment_id: d.razorpayPaymentId,
        starts_at: now.toISOString(),
        ends_at: endsAt,
      })
      .eq("business_id", business.id)
      .eq("razorpay_order_id", d.razorpayOrderId)
      .select("*")
      .maybeSingle();

    if (sub) {
      await admin
        .from("businesses")
        .update({ pilot_mode: false })
        .eq("id", business.id);

      const invNo = `LL-INV-${Date.now().toString(36).toUpperCase()}`;
      await admin.from("subscription_invoices").insert({
        subscription_id: sub.id,
        business_id: business.id,
        invoice_number: invNo,
        amount_inr: Number(sub.amount_inr) || 0,
        status: "paid",
        payment_method: "razorpay",
        razorpay_order_id: d.razorpayOrderId,
        razorpay_payment_id: d.razorpayPaymentId,
        paid_at: now.toISOString(),
      });
    }

    return NextResponse.json({ ok: true, subscription: sub });
  }

  // 5. Cancel active subscription
  if (action === "cancel_subscription") {
    const parsed = cancelSubscriptionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid cancellation." },
        { status: 400 }
      );
    }

    const query = admin
      .from("subscriptions")
      .update({
        status: "cancelled",
        cancelled_at: new Date().toISOString(),
      })
      .eq("id", parsed.data.subscriptionId);

    const { data: sub, error } = await (isAdmin
      ? query
      : query.eq("business_id", business.id)
    )
      .select("*")
      .maybeSingle();

    if (error || !sub) {
      return NextResponse.json(
        { error: error?.message ?? "Subscription not found." },
        { status: error ? 500 : 404 }
      );
    }

    return NextResponse.json({ ok: true, subscription: sub });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
