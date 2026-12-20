import Link from "next/link";
import {
  CheckCircle2,
  QrCode,
  Receipt,
  ShieldAlert,
  Store,
} from "lucide-react";
import { PrintReceiptButton } from "@/components/sales/print-receipt-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { verifyReceiptToken } from "@/lib/sales/receipt-token";
import { createAdminClient } from "@/lib/supabase/admin";

export const instant = false;

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export default async function DigitalReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ saleId: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { saleId } = await params;
  const { t } = await searchParams;
  const token = t ?? "";

  if (!verifyReceiptToken(saleId, token)) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col items-center justify-center px-4 py-12">
        <Card className="w-full border-rose-500/35">
          <CardHeader className="flex items-center gap-3">
            <ShieldAlert className="h-6 w-6 text-rose-400" />
            <div>
              <h1 className="text-lg font-bold text-white">
                Invalid or Expired Receipt Link
              </h1>
              <p className="text-xs text-[#c9b8df]">
                Verify the full receipt link from your SMS, WhatsApp, or Customer
                Dashboard.
              </p>
            </div>
          </CardHeader>
          <CardContent>
            <Link href="/customer">
              <Button className="w-full">Open LocalLoop Customer Portal</Button>
            </Link>
          </CardContent>
        </Card>
      </main>
    );
  }

  const admin = createAdminClient();
  const { data: sale } = await admin
    .from("sales")
    .select(
      "id, bill_number, customer_name, customer_phone_e164, subtotal_amount, discount_amount, tax_amount, total_amount, payment_method, payment_status, notes, sold_at, businesses(name, city, address, phone_e164, business_categories(name)), sale_items(id, item_type, item_name, unit, quantity, unit_price, line_total)"
    )
    .eq("id", saleId)
    .maybeSingle();

  if (!sale) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col items-center justify-center px-4 py-12">
        <Card className="w-full">
          <CardHeader>
            <h1 className="text-lg font-bold text-white">Receipt Not Found</h1>
          </CardHeader>
          <CardContent>
            <Link href="/customer">
              <Button className="w-full">Open LocalLoop Customer Portal</Button>
            </Link>
          </CardContent>
        </Card>
      </main>
    );
  }

  const biz = Array.isArray(sale.businesses)
    ? sale.businesses[0]
    : sale.businesses;
  const category = biz?.business_categories
    ? Array.isArray(biz.business_categories)
      ? biz.business_categories[0]
      : biz.business_categories
    : null;
  const items = Array.isArray(sale.sale_items) ? sale.sale_items : [];
  const subtotal = Number(sale.subtotal_amount) || 0;
  const discount = Number(sale.discount_amount) || 0;
  const tax = Number(sale.tax_amount) || 0;
  const total = Number(sale.total_amount) || 0;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center px-4 py-10">
      <div className="mb-4 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#8e11ba] via-[#e11d74] to-[#ff5447] text-white shadow-md shadow-pink-600/30">
            <Store className="h-4 w-4" />
          </div>
          <span className="font-extrabold tracking-tight text-white">
            LocalLoop Digital Receipt
          </span>
        </Link>
        <PrintReceiptButton />
      </div>

      <Card className="border-pink-500/35">
        <CardHeader className="space-y-3 border-b border-pink-500/20">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h1 className="text-xl font-extrabold text-white">
                {biz?.name ?? "LocalLoop Shop"}
              </h1>
              <p className="text-xs text-[#c9b8df]">
                {category?.name ?? "Local Business"}
                {biz?.city ? ` · ${biz.city}` : ""}
              </p>
              {biz?.address && (
                <p className="text-[11px] text-[#b198d4]">{biz.address}</p>
              )}
              {biz?.phone_e164 && (
                <p className="text-[11px] text-[#b198d4]">
                  Contact: {biz.phone_e164}
                </p>
              )}
            </div>
            <Badge variant={sale.payment_status === "paid" ? "success" : "warning"}>
              <CheckCircle2 className="h-3 w-3" />
              {sale.payment_status.toUpperCase()}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-pink-500/20 bg-[#120420] px-3 py-2 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-white">
              <Receipt className="h-3.5 w-3.5 text-[#ff4da6]" />
              <span>Bill #{sale.bill_number}</span>
            </div>
            <span className="text-[#b198d4]">
              {new Date(sale.sold_at).toLocaleString("en-IN")}
            </span>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 pt-4 text-xs">
          {(sale.customer_name || sale.customer_phone_e164) && (
            <div className="rounded-xl border border-pink-500/15 bg-[#120420]/80 px-3 py-2 text-[#dfd2f2]">
              Billed to:{" "}
              <strong className="text-white">
                {sale.customer_name || "Customer"}
              </strong>{" "}
              {sale.customer_phone_e164 ? `(${sale.customer_phone_e164})` : ""}
            </div>
          )}

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#b198d4]">
              Items Purchased
            </p>
            <div className="divide-y divide-pink-500/15 rounded-xl border border-pink-500/20 bg-[#120420]/70 px-3">
              {items.map((it) => (
                <div
                  key={it.id}
                  className="flex items-center justify-between gap-2 py-2.5"
                >
                  <div>
                    <p className="font-semibold text-white">{it.item_name}</p>
                    <p className="text-[11px] text-[#b198d4]">
                      {Number(it.quantity)} {it.unit} ×{" "}
                      {formatInr(Number(it.unit_price))}
                    </p>
                  </div>
                  <span className="font-bold text-white">
                    {formatInr(Number(it.line_total))}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-1.5 rounded-xl border border-pink-500/25 bg-[#120420] p-3.5">
            <div className="flex justify-between text-[#c9b8df]">
              <span>Subtotal</span>
              <span>{formatInr(subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-300">
                <span>Discount / Savings</span>
                <span>-{formatInr(discount)}</span>
              </div>
            )}
            {tax > 0 && (
              <div className="flex justify-between text-[#c9b8df]">
                <span>Tax</span>
                <span>{formatInr(tax)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-pink-500/20 pt-2 text-base font-extrabold text-white">
              <span>Total Paid ({sale.payment_method.toUpperCase()})</span>
              <span>{formatInr(total)}</span>
            </div>
          </div>

          {sale.notes && (
            <p className="text-[11px] text-[#b198d4]">Note: {sale.notes}</p>
          )}

          <div className="space-y-2 rounded-2xl border border-pink-500/25 bg-gradient-to-r from-[#220a3c] to-[#19082d] p-4 text-center">
            <p className="font-bold text-white">
              Track Rewards, Coupons &amp; All Shop Receipts in One Place
            </p>
            <p className="text-[11px] text-[#c9b8df]">
              Sign in with your mobile number on LocalLoop to unlock your loyalty
              QR and savings.
            </p>
            <Link href="/customer" className="block pt-1">
              <Button size="sm" className="w-full">
                <QrCode className="h-3.5 w-3.5" />
                Open My Loyalty &amp; Bills
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
