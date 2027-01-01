import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { computeBillBalance, type DueClaimRecord, type RawDueSaleRow } from "@/lib/sales/dues";
import { dueClaimsStorageKey } from "@/app/api/sales/dues/route";
import { createAdminClient } from "@/lib/supabase/admin";

const submitDueClaimSchema = z.object({
  saleId: z.string().uuid("Invalid bill ID."),
  amount: z.coerce.number().positive("Enter the amount paid."),
  utrReference: z
    .string()
    .trim()
    .min(4, "Enter your UPI Transaction ID / UTR reference.")
    .max(80),
  note: z.string().trim().max(200).optional().default(""),
});

export async function POST(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "customer")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = submitDueClaimSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid due payment submission." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { saleId, amount, utrReference, note } = parsed.data;

  const { data: sale, error: saleErr } = await admin
    .from("sales")
    .select(
      "id, business_id, bill_number, customer_name, customer_phone_e164, total_amount, payment_method, payment_status, sold_at, notes, payments(id, amount, payment_method, reference_no, paid_at)"
    )
    .eq("id", saleId)
    .maybeSingle();

  if (saleErr || !sale) {
    return NextResponse.json({ error: "Bill not found." }, { status: 404 });
  }

  // Verify this bill belongs to this customer's verified phone number
  if (
    ctx.phoneE164 &&
    sale.customer_phone_e164 &&
    sale.customer_phone_e164 !== ctx.phoneE164
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const computed = computeBillBalance(sale as RawDueSaleRow);
  if (computed.dueAmount <= 0) {
    return NextResponse.json(
      { error: "This bill has no remaining due balance." },
      { status: 400 }
    );
  }

  const storageKey = dueClaimsStorageKey(sale.business_id);
  const { data: existingRow } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", storageKey)
    .maybeSingle();

  const existingClaims = Array.isArray(existingRow?.value)
    ? (existingRow.value as DueClaimRecord[])
    : [];

  const claim: DueClaimRecord = {
    id: crypto.randomUUID(),
    saleId: sale.id,
    billNumber: sale.bill_number,
    customerName: sale.customer_name || ctx.fullName || "Customer",
    customerPhone: sale.customer_phone_e164 || ctx.phoneE164 || null,
    amount: Math.min(amount, computed.dueAmount),
    utrReference,
    note,
    submittedAt: new Date().toISOString(),
  };

  await admin.from("platform_settings").upsert({
    key: storageKey,
    value: [claim, ...existingClaims.filter((c) => c.saleId !== sale.id)].slice(0, 200),
    updated_at: new Date().toISOString(),
  });

  try {
    await admin.from("audit_logs").insert({
      actor_user_id: ctx.userId,
      business_id: sale.business_id,
      action: "customer.due_payment_submitted",
      entity_type: "sale",
      entity_id: sale.id,
      metadata: {
        bill_number: sale.bill_number,
        amount: claim.amount,
        utr_reference: utrReference,
      },
    });
  } catch {
    // Non-blocking audit log
  }

  return NextResponse.json({
    ok: true,
    claim,
    message: `Payment proof ₹${claim.amount} (UTR: ${utrReference}) sent to the shop for confirmation!`,
  });
}
