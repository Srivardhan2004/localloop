import { NextResponse } from "next/server";
import { z } from "zod";
import { getSalesActorContext } from "@/lib/sales/access";
import {
  computeBillBalance,
  computeCustomerDueLedger,
  roundInr,
  type DueClaimRecord,
  type RawDueSaleRow,
} from "@/lib/sales/dues";
import { createAdminClient } from "@/lib/supabase/admin";

const settleDueSchema = z.object({
  saleId: z.string().uuid("Invalid bill ID."),
  amount: z.coerce
    .number()
    .positive("Payment amount must be greater than ₹0."),
  paymentMethod: z
    .enum(["cash", "upi", "card", "bank_transfer", "other"])
    .default("cash"),
  referenceNo: z.string().trim().max(80).optional().default(""),
  claimId: z.string().trim().optional(),
});

export function dueClaimsStorageKey(businessId: string): string {
  return `due_claims:${businessId}`;
}

export async function GET() {
  const access = await getSalesActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canBill && !access.actor.canViewReports) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const admin = createAdminClient();
  const [{ data: saleRows, error }, { data: claimRow }] = await Promise.all([
    admin
      .from("sales")
      .select(
        "id, bill_number, customer_name, customer_phone_e164, total_amount, payment_method, payment_status, sold_at, notes, payments(id, amount, payment_method, reference_no, paid_at), sale_items(item_name, quantity, line_total)"
      )
      .eq("business_id", access.actor.businessId)
      .neq("payment_status", "refunded")
      .order("sold_at", { ascending: false })
      .limit(400),
    admin
      .from("platform_settings")
      .select("value")
      .eq("key", dueClaimsStorageKey(access.actor.businessId))
      .maybeSingle(),
  ]);

  if (error) {
    return NextResponse.json(
      { error: error.message || "Failed to load due ledger." },
      { status: 500 }
    );
  }

  const ledger = computeCustomerDueLedger((saleRows ?? []) as RawDueSaleRow[]);
  const claims = Array.isArray(claimRow?.value)
    ? (claimRow.value as DueClaimRecord[])
    : [];

  return NextResponse.json({
    ok: true,
    ...ledger,
    claims,
  });
}

export async function POST(request: Request) {
  const access = await getSalesActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canBill) {
    return NextResponse.json(
      { error: "You do not have billing permission to settle due payments." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = settleDueSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payment details." },
      { status: 400 }
    );
  }

  const { saleId, amount, paymentMethod, referenceNo, claimId } = parsed.data;
  const admin = createAdminClient();

  const { data: sale, error: saleErr } = await admin
    .from("sales")
    .select(
      "id, bill_number, customer_name, customer_phone_e164, total_amount, payment_method, payment_status, sold_at, notes, payments(id, amount, payment_method, reference_no, paid_at)"
    )
    .eq("id", saleId)
    .eq("business_id", access.actor.businessId)
    .maybeSingle();

  if (saleErr || !sale) {
    return NextResponse.json({ error: "Due bill not found." }, { status: 404 });
  }

  if (sale.payment_status === "refunded") {
    return NextResponse.json(
      { error: "Cannot collect payment on a refunded bill." },
      { status: 400 }
    );
  }

  const current = computeBillBalance(sale as RawDueSaleRow);
  if (current.dueAmount <= 0) {
    return NextResponse.json(
      { error: `Bill ${sale.bill_number} is already fully paid.` },
      { status: 400 }
    );
  }

  const appliedAmount = roundInr(Math.min(amount, current.dueAmount));
  if (appliedAmount <= 0) {
    return NextResponse.json(
      { error: "Settlement amount must be greater than ₹0." },
      { status: 400 }
    );
  }

  const { error: payErr } = await admin.from("payments").insert({
    business_id: access.actor.businessId,
    sale_id: sale.id,
    amount: appliedAmount,
    payment_method: paymentMethod,
    reference_no: referenceNo || null,
    received_by: access.actor.userId,
  });

  if (payErr) {
    return NextResponse.json(
      { error: payErr.message || "Failed to record due payment." },
      { status: 500 }
    );
  }

  const nextPaid = roundInr(current.paidAmount + appliedAmount);
  const nextDue = Math.max(0, roundInr(current.totalAmount - nextPaid));

  // Clear pending claim if settled/matched
  if (claimId || nextDue === 0) {
    try {
      const storageKey = dueClaimsStorageKey(access.actor.businessId);
      const { data: claimRow } = await admin
        .from("platform_settings")
        .select("value")
        .eq("key", storageKey)
        .maybeSingle();

      if (Array.isArray(claimRow?.value)) {
        const filtered = (claimRow.value as DueClaimRecord[]).filter(
          (c) => (claimId ? c.id !== claimId : c.saleId !== sale.id)
        );
        await admin.from("platform_settings").upsert({
          key: storageKey,
          value: filtered,
          updated_at: new Date().toISOString(),
        });
      }
    } catch {
      // Non-blocking claim cleanup
    }
  }

  // Send in-app confirmation notice to customer if linked
  if (sale.customer_phone_e164) {
    try {
      const { data: cLink } = await admin
        .from("customer_business_links")
        .select("id, customer_user_id")
        .eq("business_id", access.actor.businessId)
        .eq("phone_e164", sale.customer_phone_e164)
        .maybeSingle();

      if (cLink) {
        await admin.from("notifications").insert({
          business_id: access.actor.businessId,
          customer_link_id: cLink.id,
          customer_user_id: cLink.customer_user_id,
          notification_type: "receipt",
          title:
            nextDue === 0
              ? `Due Cleared: ${sale.bill_number}`
              : `Due Payment Received: ₹${appliedAmount}`,
          body:
            nextDue === 0
              ? `Thank you! Paid ₹${appliedAmount} via ${paymentMethod.toUpperCase()} for Bill ${sale.bill_number} at ${access.actor.businessName}. Balance due is now ₹0.`
              : `Received ₹${appliedAmount} via ${paymentMethod.toUpperCase()} for Bill ${sale.bill_number}. Remaining due: ₹${nextDue}.`,
        });
      }
    } catch {
      // Non-blocking notification
    }
  }

  try {
    await admin.from("audit_logs").insert({
      actor_user_id: access.actor.userId,
      business_id: access.actor.businessId,
      action: "sale.due_settled",
      entity_type: "sale",
      entity_id: sale.id,
      metadata: {
        bill_number: sale.bill_number,
        paid_now: appliedAmount,
        payment_method: paymentMethod,
        remaining_due: nextDue,
      },
    });
  } catch {
    // Non-blocking audit log
  }

  return NextResponse.json({
    ok: true,
    saleId: sale.id,
    billNumber: sale.bill_number,
    paidNow: appliedAmount,
    paidAmount: nextPaid,
    remainingDue: nextDue,
  });
}
