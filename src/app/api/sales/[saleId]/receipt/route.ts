import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeIndianPhone } from "@/lib/auth/phone";
import { sendTransactionalReceiptMessage } from "@/lib/messaging/msg91";
import { getSalesActorContext } from "@/lib/sales/access";
import { buildReceiptUrl, resolvePublicOrigin } from "@/lib/sales/receipt-token";
import { createAdminClient } from "@/lib/supabase/admin";

const sendReceiptSchema = z.object({
  channels: z
    .array(z.enum(["sms", "whatsapp"]))
    .min(1)
    .default(["sms"]),
  phone: z.string().trim().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ saleId: string }> }
) {
  const access = await getSalesActorContext();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  if (!access.actor.canBill && !access.actor.canViewReports) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { saleId } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = sendReceiptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid receipt request." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: sale, error: saleErr } = await admin
    .from("sales")
    .select(
      "id, bill_number, customer_name, customer_phone_e164, discount_amount, total_amount, payment_method"
    )
    .eq("id", saleId)
    .eq("business_id", access.actor.businessId)
    .maybeSingle();

  if (saleErr || !sale) {
    return NextResponse.json({ error: "Bill not found." }, { status: 404 });
  }

  const targetPhone = parsed.data.phone
    ? normalizeIndianPhone(parsed.data.phone)
    : sale.customer_phone_e164;

  if (!targetPhone) {
    return NextResponse.json(
      { error: "Enter a valid 10-digit customer mobile number first." },
      { status: 400 }
    );
  }

  const { data: saleItems } = await admin
    .from("sale_items")
    .select("item_name, quantity, line_total")
    .eq("sale_id", sale.id)
    .eq("business_id", access.actor.businessId)
    .limit(10);

  const itemsSummary = (saleItems ?? [])
    .slice(0, 4)
    .map((l) => `${l.item_name} x${l.quantity} (₹${l.line_total})`)
    .join(", ")
    .concat((saleItems ?? []).length > 4 ? ` +${(saleItems ?? []).length - 4} more` : "");

  const origin = resolvePublicOrigin(request);
  const receiptUrl = buildReceiptUrl({ origin, saleId: sale.id });
  const wantSms = parsed.data.channels.includes("sms");
  const wantWhatsapp = parsed.data.channels.includes("whatsapp");

  const receiptDelivery = await sendTransactionalReceiptMessage({
    businessId: access.actor.businessId,
    phoneE164: targetPhone,
    customerName: sale.customer_name || "Customer",
    businessName: access.actor.businessName,
    billNumber: sale.bill_number,
    totalAmount: Number(sale.total_amount ?? 0),
    discountAmount: Number(sale.discount_amount ?? 0),
    paymentMethod: sale.payment_method || "cash",
    receiptUrl,
    itemsSummary,
    forceResend: true,
    channels: { sms: wantSms, whatsapp: wantWhatsapp },
  });

  if (!receiptDelivery.sent) {
    return NextResponse.json(
      { error: receiptDelivery.statusNote },
      { status: 503 }
    );
  }

  return NextResponse.json({
    ok: true,
    receiptUrl,
    receiptDelivery,
  });
}
