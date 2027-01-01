import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CheckCircle2,
  HeartHandshake,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  Store,
} from "lucide-react";
import { T } from "@/components/i18n/language-provider";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { PrintReceiptButton } from "@/components/sales/print-receipt-button";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { QrCodeImage } from "@/components/customer/qr-card-svg";
import { buildUpiPaymentUri } from "@/lib/sales/upi";
import { createAdminClient } from "@/lib/supabase/admin";

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function DigitalReceiptPage({
  params,
}: {
  params: Promise<{ saleId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-2xl px-4 py-12 text-center text-sm text-slate-500">
          Loading digital invoice...
        </div>
      }
    >
      <DigitalReceiptContent params={params} />
    </Suspense>
  );
}

async function DigitalReceiptContent({
  params,
}: {
  params: Promise<{ saleId: string }>;
}) {
  const { saleId } = await params;
  const admin = createAdminClient();

  const { data: sale, error: saleErr } = await admin
    .from("sales")
    .select(
      `
      id,
      business_id,
      bill_number,
      customer_name,
      customer_phone_e164,
      subtotal_amount,
      discount_amount,
      tax_amount,
      total_amount,
      payment_method,
      payment_status,
      sold_at,
      notes,
      payments (
        amount,
        payment_method,
        paid_at
      ),
      sale_items (
        id,
        item_type,
        item_name,
        unit,
        quantity,
        unit_price,
        line_total
      )
    `
    )
    .eq("id", saleId)
    .maybeSingle();

  if (saleErr || !sale) {
    notFound();
  }

  const [{ data: business }, { data: settings }] = await Promise.all([
    admin
      .from("businesses")
      .select("id, name, phone_e164, email, address, city, state, pincode")
      .eq("id", sale.business_id)
      .maybeSingle(),
    admin
      .from("business_settings")
      .select("enabled_modules")
      .eq("business_id", sale.business_id)
      .maybeSingle(),
  ]);

  const modules =
    (settings?.enabled_modules as Record<string, unknown> | null) ?? {};
  const upiId = typeof modules.upi_id === "string" ? modules.upi_id : "";
  const customQrImage =
    typeof modules.upi_qr_image === "string" ? modules.upi_qr_image : "";
  const defaultCustomNote =
    typeof modules.custom_receipt_note === "string"
      ? modules.custom_receipt_note
      : "";

  const businessName = business?.name ?? "LocalLoop Store";
  const items = Array.isArray(sale.sale_items) ? sale.sale_items : [];
  const fullAddress = [
    business?.address,
    business?.city,
    business?.state,
    business?.pincode,
  ]
    .filter(Boolean)
    .join(", ");

  const soldDateLabel = new Date(sale.sold_at).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  const subtotal = Number(sale.subtotal_amount ?? 0);
  const discount = Number(sale.discount_amount ?? 0);
  const tax = Number(sale.tax_amount ?? 0);
  const grandTotal = Number(sale.total_amount ?? 0);
  const paymentsList = Array.isArray(sale.payments) ? sale.payments : [];
  const paidAmount =
    Math.round(
      paymentsList.reduce((sum, p) => sum + (Number(p.amount) || 0), 0) * 100
    ) / 100;
  const dueAmount =
    sale.payment_status === "refunded"
      ? 0
      : Math.max(0, Math.round((grandTotal - paidAmount) * 100) / 100);
  const customGreeting =
    (typeof sale.notes === "string" && sale.notes.trim()) || defaultCustomNote;

  return (
    <div className="min-h-screen px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-4">
        {/* Top Action Bar (hidden on print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-blue-600 hover:underline dark:text-yellow-300"
          >
            <Store className="h-4 w-4" />
            LocalLoop Digital Invoice
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <LanguageSwitcher compact />
            <ThemeSwitcher compact />
            <PrintReceiptButton />
          </div>
        </div>

        {/* Printable Welcoming Invoice Sheet */}
        <Card className="ll-print-receipt overflow-hidden border-2 border-slate-200 bg-white shadow-xl dark:border-purple-500/35 dark:bg-[#100b1a]">
          {/* Welcoming Store Banner */}
          <div className="border-b border-slate-200 bg-gradient-to-r from-blue-600/10 via-white to-orange-500/10 px-6 py-5 dark:border-purple-500/30 dark:from-purple-600/20 dark:via-[#100b1a] dark:to-yellow-400/15">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-blue-600 dark:text-yellow-400">
                  <Sparkles className="h-3.5 w-3.5" />
                  <T k="thankYouShopping" />
                </p>
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  {businessName}
                </h1>
                {fullAddress && (
                  <p className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    {fullAddress}
                  </p>
                )}
                {business?.phone_e164 && (
                  <p className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <Phone className="h-3.5 w-3.5 shrink-0" />
                    {business.phone_e164}
                  </p>
                )}
              </div>

              <div className="text-left sm:text-right">
                <Badge
                  variant={
                    sale.payment_status === "refunded" || dueAmount > 0
                      ? "warning"
                      : "success"
                  }
                >
                  <CheckCircle2 className="mr-1 h-3 w-3" />
                  {sale.payment_status === "refunded"
                    ? "REFUNDED BILL"
                    : dueAmount > 0
                      ? `DUE PENDING (${formatInr(dueAmount)})`
                      : "PAID & VERIFIED"}
                </Badge>
                <p className="mt-2 font-mono text-sm font-bold text-slate-900 dark:text-white">
                  Bill #{sale.bill_number}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-300">
                  {soldDateLabel}
                </p>
              </div>
            </div>
          </div>

          <CardContent className="space-y-5 p-6 text-sm">
            {/* Customer & Payment Metadata */}
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-purple-500/25 dark:bg-slate-900/50 sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Billed To
                </p>
                <p className="font-bold text-slate-900 dark:text-white">
                  {sale.customer_name || "Valued Walk-In Customer"}
                </p>
                {sale.customer_phone_e164 && (
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Mobile: {sale.customer_phone_e164}
                  </p>
                )}
              </div>
              <div className="sm:text-right">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Payment Details
                </p>
                <p className="font-bold text-slate-900 dark:text-white">
                  Method: {String(sale.payment_method || "cash").toUpperCase()}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Items Purchased: {items.length} line(s)
                </p>
              </div>
            </div>

            {/* Complete Itemized Invoice Table */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-purple-500/25">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-slate-200 bg-slate-100/80 text-[11px] uppercase tracking-wider text-slate-600 dark:border-purple-500/25 dark:bg-slate-900 dark:text-slate-300">
                  <tr>
                    <th className="px-3.5 py-2.5">Item / Service</th>
                    <th className="px-2.5 py-2.5 text-center">Qty</th>
                    <th className="px-2.5 py-2.5 text-right">Rate</th>
                    <th className="px-3.5 py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-purple-500/20">
                  {items.map((it) => (
                    <tr key={it.id}>
                      <td className="px-3.5 py-2.5">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {it.item_name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {it.item_type === "service" ? "Service" : "Product"} ·{" "}
                          {it.unit}
                        </p>
                      </td>
                      <td className="px-2.5 py-2.5 text-center font-medium">
                        {Number(it.quantity)}
                      </td>
                      <td className="px-2.5 py-2.5 text-right text-slate-600 dark:text-slate-300">
                        {formatInr(Number(it.unit_price))}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-bold text-slate-900 dark:text-white">
                        {formatInr(Number(it.line_total))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals Breakdown */}
            <div className="ml-auto max-w-xs space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Subtotal</span>
                <span>{formatInr(subtotal)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between font-semibold text-emerald-600 dark:text-emerald-400">
                  <span>Your Savings / Discount</span>
                  <span>-{formatInr(discount)}</span>
                </div>
              )}
              {tax > 0 && (
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Taxes / GST</span>
                  <span>{formatInr(tax)}</span>
                </div>
              )}
              <div className="flex justify-between border-t-2 border-slate-200 pt-2 text-lg font-extrabold text-slate-900 dark:border-purple-500/35 dark:text-white">
                <span>
                  <T k="grandTotal" />
                </span>
                <span>{formatInr(grandTotal)}</span>
              </div>
              {dueAmount > 0 && (
                <>
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>Paid So Far</span>
                    <span>{formatInr(paidAmount)}</span>
                  </div>
                  <div className="flex justify-between rounded-lg bg-orange-50 px-2.5 py-1.5 font-extrabold text-orange-700 dark:bg-yellow-400/15 dark:text-yellow-300">
                    <span>Balance Due</span>
                    <span>{formatInr(dueAmount)}</span>
                  </div>
                </>
              )}
            </div>

            {/* Savings Celebration Pill */}
            {discount > 0 && (
              <div className="rounded-xl border border-emerald-300/70 bg-emerald-50/90 px-4 py-2.5 text-center text-xs font-bold text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/40 dark:text-emerald-200">
                You saved {formatInr(discount)} on this visit with {businessName}!
              </div>
            )}

            {/* Shop Owner's Custom Welcoming Note / Special Offer */}
            {customGreeting && (
              <div className="rounded-xl border border-orange-300/80 bg-orange-50/80 px-4 py-3 text-xs text-orange-950 dark:border-yellow-400/45 dark:bg-yellow-400/10 dark:text-yellow-100">
                <p className="font-bold uppercase tracking-wider text-orange-700 dark:text-yellow-300">
                  Message from {businessName}
                </p>
                <p className="mt-1 whitespace-pre-wrap leading-relaxed">
                  {customGreeting}
                </p>
              </div>
            )}

            {/* UPI Payment QR if applicable (UPI bill OR remaining due balance) */}
            {(sale.payment_method === "upi" || dueAmount > 0) &&
              (customQrImage || upiId) && (
              <div className="flex flex-wrap items-center gap-4 rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 dark:border-purple-500/35 dark:bg-purple-950/30">
                {customQrImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={customQrImage}
                    alt={`${businessName} UPI QR`}
                    className="h-24 w-24 rounded-lg border border-slate-200 bg-white object-contain p-1"
                  />
                ) : (
                  <QrCodeImage
                    value={buildUpiPaymentUri({
                      upiId,
                      businessName,
                      amount: dueAmount > 0 ? dueAmount : grandTotal,
                      note: sale.bill_number,
                    })}
                    size={96}
                  />
                )}
                <div className="text-xs">
                  <p className="font-bold text-slate-900 dark:text-white">
                    {dueAmount > 0
                      ? `Pay Remaining Due (${formatInr(dueAmount)}) via UPI`
                      : "Pay / Verify via Shop UPI"}
                  </p>
                  <p className="text-slate-600 dark:text-slate-300">
                    Scan with any UPI app for{" "}
                    {formatInr(dueAmount > 0 ? dueAmount : grandTotal)}
                  </p>
                  {upiId && (
                    <p className="mt-0.5 font-mono text-[11px] text-blue-700 dark:text-yellow-300">
                      UPI ID: {upiId}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Welcoming Footer */}
            <div className="border-t border-dashed border-slate-300 pt-4 text-center text-xs text-slate-600 dark:border-purple-500/30 dark:text-slate-300">
              <p className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-white">
                <HeartHandshake className="h-4 w-4 text-orange-500 dark:text-yellow-400" />
                We truly appreciate your business — Visit us again soon!
              </p>
              <p className="mt-1 flex items-center justify-center gap-1 text-[11px] text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-blue-600 dark:text-purple-400" />
                Digital Loyalty & Verified Billing powered by LocalLoop
              </p>
              <div className="no-print mt-3 flex flex-wrap justify-center gap-3">
                <Link
                  href="/customer"
                  className="text-xs font-semibold text-blue-600 hover:underline dark:text-yellow-300"
                >
                  Open My Loyalty Rewards & Offers →
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
