import { NextResponse } from "next/server";
import { verifyRazorpayWebhookSignature } from "@/lib/billing/subscriptions";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return NextResponse.json(
      { error: "Razorpay webhook secret is not configured." },
      { status: 503 }
    );
  }

  const signature = request.headers.get("x-razorpay-signature") ?? "";
  const rawBody = await request.text();

  const valid = verifyRazorpayWebhookSignature({
    rawBody,
    signature,
    webhookSecret,
  });

  if (!valid) {
    return NextResponse.json(
      { error: "Invalid webhook signature." },
      { status: 401 }
    );
  }

  let payload: {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          amount?: number;
          error_description?: string;
        };
      };
    };
  };

  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid webhook JSON." }, { status: 400 });
  }

  const eventName = payload.event ?? "";
  const payment = payload.payload?.payment?.entity;
  const orderId = payment?.order_id;
  const paymentId = payment?.id;

  const admin = createAdminClient();

  if (orderId && (eventName === "payment.captured" || eventName === "order.paid")) {
    const nowIso = new Date().toISOString();
    const { data: sub } = await admin
      .from("subscriptions")
      .select("id, business_id, amount_inr, billing_cycle, status")
      .eq("razorpay_order_id", orderId)
      .maybeSingle();

    if (sub && sub.status !== "active") {
      const days = sub.billing_cycle === "yearly" ? 365 : 30;
      const endsAt = new Date(
        Date.now() + days * 24 * 60 * 60 * 1000
      ).toISOString();

      await admin
        .from("subscriptions")
        .update({
          status: "active",
          razorpay_payment_id: paymentId ?? null,
          starts_at: nowIso,
          ends_at: endsAt,
        })
        .eq("id", sub.id);

      await admin
        .from("businesses")
        .update({ pilot_mode: false })
        .eq("id", sub.business_id);

      await admin.from("subscription_invoices").upsert(
        {
          subscription_id: sub.id,
          business_id: sub.business_id,
          invoice_number: `RZP-${orderId.slice(-8).toUpperCase()}`,
          amount_inr: Number(sub.amount_inr) || 0,
          status: "paid",
          payment_method: "razorpay",
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId ?? null,
          paid_at: nowIso,
        },
        { onConflict: "invoice_number" }
      );
    }
  } else if (orderId && eventName === "payment.failed") {
    const { data: sub } = await admin
      .from("subscriptions")
      .select("id, business_id, amount_inr")
      .eq("razorpay_order_id", orderId)
      .maybeSingle();

    if (sub) {
      await admin
        .from("subscriptions")
        .update({ status: "past_due" })
        .eq("id", sub.id);

      await admin.from("subscription_invoices").insert({
        subscription_id: sub.id,
        business_id: sub.business_id,
        invoice_number: `RZP-FAIL-${Date.now().toString(36).toUpperCase()}`,
        amount_inr: Number(sub.amount_inr) || 0,
        status: "failed",
        payment_method: "razorpay",
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId ?? null,
        failure_reason:
          payment?.error_description ?? "Payment failed via Razorpay webhook",
      });
    }
  }

  return NextResponse.json({ received: true });
}
