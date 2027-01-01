"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Mail,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  Send,
  ShoppingCart,
  Smartphone,
  Trash2,
} from "lucide-react";
import { QrCodeImage } from "@/components/customer/qr-card-svg";
import { CustomerDuesCard } from "./customer-dues-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  AnimatedCounter,
  AnimatedUndoBanner,
} from "@/components/ui/motion-primitives";
import type { SalesProfitSummary } from "@/lib/sales/billing";
import { buildUpiPaymentUri } from "@/lib/sales/upi";
import { enqueueOfflineBill } from "@/lib/pwa/offline-sync";

export interface PosSellableItem {
  productId: string;
  variantId: string;
  productName: string;
  variantName: string;
  sku: string | null;
  barcode: string | null;
  unit: string;
  sellingPrice: number;
  clearancePrice: number | null;
  availableQty: number;
}

export interface SaleHistoryRow {
  id: string;
  bill_number: string;
  customer_name: string | null;
  customer_phone_e164: string | null;
  subtotal_amount: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  paid_amount?: number;
  due_amount?: number;
  payment_method: string;
  payment_status: "paid" | "partial_refund" | "refunded";
  sold_at: string;
  receipt_url?: string;
  receipt_delivery_note?: string;
  sale_items: Array<{
    id: string;
    item_type: string;
    item_name: string;
    unit: string;
    quantity: number;
    unit_price: number;
    line_total: number;
  }>;
}

type CartItem =
  | {
      key: string;
      itemType: "product";
      productId: string;
      variantId: string;
      name: string;
      unit: string;
      unitPrice: number;
      maxQty: number;
      quantity: number;
    }
  | {
      key: string;
      itemType: "service";
      name: string;
      unit: string;
      unitPrice: number;
      quantity: number;
    };

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function PosPanel({
  businessName,
  ownerUpiId = null,
  ownerQrImage = null,
  isOwner = false,
  sellableItems,
  initialSales,
  initialSummary,
  taxEnabled,
  branches,
  migrationMissing = false,
}: {
  businessName: string;
  ownerUpiId?: string | null;
  ownerQrImage?: string | null;
  isOwner?: boolean;
  sellableItems: PosSellableItem[];
  initialSales: SaleHistoryRow[];
  initialSummary: SalesProfitSummary;
  taxEnabled: boolean;
  branches: Array<{ id: string; name: string }>;
  migrationMissing?: boolean;
}) {
  const router = useRouter();
  const [catalogItems, setCatalogItems] =
    useState<PosSellableItem[]>(sellableItems);
  const [sales, setSales] = useState<SaleHistoryRow[]>(initialSales);
  const [summary, setSummary] = useState<SalesProfitSummary>(initialSummary);
  const [upiId, setUpiId] = useState<string>(ownerUpiId ?? "");
  const [qrMode, setQrMode] = useState<"custom" | "upi">(
    ownerQrImage ? "custom" : "upi"
  );
  const [editingUpi, setEditingUpi] = useState(false);
  const [upiDraft, setUpiDraft] = useState<string>(ownerUpiId ?? "");
  const [savingUpi, setSavingUpi] = useState(false);
  const [upiConfirmed, setUpiConfirmed] = useState(false);
  const [sendReceiptOnCheckout, setSendReceiptOnCheckout] = useState(true);
  const [sendingReceiptId, setSendingReceiptId] = useState<string | null>(null);
  const [showLargeQr, setShowLargeQr] = useState(false);
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);

  // Custom Service Line
  const [serviceName, setServiceName] = useState("");
  const [servicePrice, setServicePrice] = useState("");

  // Checkout fields
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customReceiptMessage, setCustomReceiptMessage] = useState("");
  const [billDiscount, setBillDiscount] = useState("0");
  const [couponCode, setCouponCode] = useState("");
  const [couponInfo, setCouponInfo] = useState<{
    code: string;
    title: string;
    discountAmount: number;
  } | null>(null);
  const [taxRatePercent, setTaxRatePercent] = useState(taxEnabled ? "5" : "0");
  const [paymentMethod, setPaymentMethod] = useState<
    "upi" | "cash" | "card" | "bank_transfer" | "other" | "due"
  >("upi");
  const [paidAmountNow, setPaidAmountNow] = useState("0");
  const [duesRefreshKey, setDuesRefreshKey] = useState(0);
  const [referenceNo, setReferenceNo] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    crypto.randomUUID()
  );

  // Receipt & Refund states
  const [receiptSale, setReceiptSale] = useState<SaleHistoryRow | null>(null);
  const [receiptPhoneDraft, setReceiptPhoneDraft] = useState("");
  const [receiptEmailDraft, setReceiptEmailDraft] = useState("");
  const [receiptNoteDraft, setReceiptNoteDraft] = useState("");
  const [refundTarget, setRefundTarget] = useState<SaleHistoryRow | null>(null);
  const [refundReason, setRefundReason] = useState("");
  const [refundRestock, setRefundRestock] = useState(true);
  const [removedCartUndo, setRemovedCartUndo] = useState<CartItem | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [customerLookupNote, setCustomerLookupNote] = useState<string | null>(null);
  const [lookupDetails, setLookupDetails] = useState<{
    isReturning: boolean;
    totalVisits: number;
    totalSpent: number;
    loyaltyCard: {
      card_code: string;
      current_visits: number;
      points_balance: number;
      program_name: string | null;
    } | null;
    availableRewards: Array<{
      id: string;
      title: string;
      reward_type: string;
      reward_value: number;
    }>;
    activeCoupons: Array<{
      id: string;
      code: string;
      title: string;
      discount_type: string;
      discount_value: number;
      min_order_amount: number;
    }>;
  } | null>(null);
  const [selectedReward, setSelectedReward] = useState<{
    id: string;
    title: string;
    discountAmount: number;
  } | null>(null);

  async function handleLookupCustomer() {
    if (!customerPhone.trim()) return;
    setCustomerLookupNote(null);
    setLookupDetails(null);
    setSelectedReward(null);
    const res = await fetch(
      `/api/crm/lookup?phone=${encodeURIComponent(customerPhone)}`
    );
    const data = (await res.json()) as {
      found?: boolean;
      isReturning?: boolean;
      customer?: {
        full_name: string;
        total_visits: number;
        total_spent: number;
      } | null;
      loyaltyCard?: {
        card_code: string;
        current_visits: number;
        points_balance: number;
        program_name: string | null;
      } | null;
      availableRewards?: Array<{
        id: string;
        title: string;
        reward_type: string;
        reward_value: number;
      }>;
      activeCoupons?: Array<{
        id: string;
        code: string;
        title: string;
        discount_type: string;
        discount_value: number;
        min_order_amount: number;
      }>;
      error?: string;
    };
    if (!res.ok) {
      setCustomerLookupNote(data.error ?? "Invalid mobile number");
      return;
    }
    if (data.found && data.customer) {
      setCustomerName(data.customer.full_name);
      setCustomerLookupNote(
        `Returning Customer: ${data.customer.full_name} (${data.customer.total_visits} visits)`
      );
      setLookupDetails({
        isReturning: Boolean(data.isReturning),
        totalVisits: data.customer.total_visits,
        totalSpent: data.customer.total_spent,
        loyaltyCard: data.loyaltyCard ?? null,
        availableRewards: data.availableRewards ?? [],
        activeCoupons: data.activeCoupons ?? [],
      });
    } else {
      setCustomerLookupNote("New customer — first visit will be registered on checkout.");
      setLookupDetails({
        isReturning: false,
        totalVisits: 0,
        totalSpent: 0,
        loyaltyCard: null,
        availableRewards: [],
        activeCoupons: data.activeCoupons ?? [],
      });
    }
  }

  function addProductToCart(item: PosSellableItem) {
    if (item.availableQty <= 0) return;
    const effectivePrice =
      item.clearancePrice !== null ? item.clearancePrice : item.sellingPrice;
    const key = `prod-${item.variantId}`;
    const displayName =
      item.variantName && item.variantName !== "Standard"
        ? `${item.productName} (${item.variantName})`
        : item.productName;

    setCart((prev) => {
      const existing = prev.find((c) => c.key === key);
      if (existing && existing.itemType === "product") {
        if (existing.quantity >= item.availableQty) return prev;
        return prev.map((c) =>
          c.key === key ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [
        ...prev,
        {
          key,
          itemType: "product",
          productId: item.productId,
          variantId: item.variantId,
          name: displayName,
          unit: item.unit,
          unitPrice: effectivePrice,
          maxQty: item.availableQty,
          quantity: 1,
        },
      ];
    });
  }

  function addServiceToCart(e: React.FormEvent) {
    e.preventDefault();
    if (!serviceName.trim()) return;
    const price = Number(servicePrice) || 0;
    const key = `svc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setCart((prev) => [
      ...prev,
      {
        key,
        itemType: "service",
        name: serviceName.trim(),
        unit: "service",
        unitPrice: price,
        quantity: 1,
      },
    ]);
    setServiceName("");
    setServicePrice("");
  }

  function updateQty(key: string, nextQty: number, removeIfZero = true) {
    if (Number.isNaN(nextQty)) return;
    const rounded = Math.round(nextQty * 100) / 100;
    if (rounded <= 0) {
      if (removeIfZero) {
        const target = cart.find((c) => c.key === key) ?? null;
        if (target) setRemovedCartUndo(target);
        setCart((prev) => prev.filter((c) => c.key !== key));
      }
      return;
    }
    setCart((prev) =>
      prev.map((c) => {
        if (c.key !== key) return c;
        if (c.itemType === "product") {
          return { ...c, quantity: Math.min(c.maxQty, rounded) };
        }
        return { ...c, quantity: rounded };
      })
    );
  }

  const subtotal = cart.reduce((s, c) => s + c.quantity * c.unitPrice, 0);
  const couponDisc = couponInfo ? couponInfo.discountAmount : 0;
  const rewardDisc = selectedReward ? selectedReward.discountAmount : 0;
  const discount = Math.min(
    subtotal,
    Math.max(0, (Number(billDiscount) || 0) + couponDisc + rewardDisc)
  );
  const taxable = Math.max(0, subtotal - discount);
  const tax = (taxable * Math.max(0, Number(taxRatePercent) || 0)) / 100;
  const grandTotal = Math.round((taxable + tax) * 100) / 100;

  async function applyCouponCode(rawCode: string) {
    const clean = rawCode.trim().toUpperCase();
    if (!clean) return;
    setError(null);
    setCouponCode(clean);
    const res = await fetch("/api/loyalty/coupons/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: clean,
        subtotal,
        customerPhone,
      }),
    });
    const data = (await res.json()) as {
      valid?: boolean;
      code?: string;
      title?: string;
      discountAmount?: number;
      error?: string;
    };
    if (!res.ok || !data.valid) {
      setCouponInfo(null);
      setError(data.error ?? "Invalid coupon.");
      return;
    }
    setCouponInfo({
      code: data.code!,
      title: data.title!,
      discountAmount: data.discountAmount ?? 0,
    });
  }

  async function handleApplyCoupon() {
    await applyCouponCode(couponCode);
  }

  async function refreshSales() {
    const res = await fetch("/api/sales");
    if (res.ok) {
      const data = (await res.json()) as {
        sales?: SaleHistoryRow[];
        summary?: SalesProfitSummary;
      };
      if (data.sales) setSales(data.sales);
      if (data.summary) setSummary(data.summary);
    }
    router.refresh();
  }

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (cart.length === 0) return;
    if (paymentMethod === "upi" && upiId.trim() && !upiConfirmed) {
      setError("Please show the Business Owner UPI QR and check 'Confirm UPI Payment Received' first.");
      return;
    }
    if (
      paymentMethod === "due" &&
      !customerName.trim() &&
      !customerPhone.trim()
    ) {
      setError(
        "Enter the customer's name or 10-digit mobile number to save a Pay Later / Due bill."
      );
      return;
    }
    setError(null);
    setMessage(null);
    setBusy(true);

    const parsedPaidNow =
      paymentMethod === "due"
        ? Math.max(0, Math.min(grandTotal, Number(paidAmountNow) || 0))
        : undefined;

    const billPayload = {
      idempotencyKey,
      branchId: branchId || null,
      customerName,
      customerPhone,
      customerEmail,
      paymentMethod,
      paidAmountNow: parsedPaidNow,
      referenceNo,
      billDiscount: Math.max(0, Number(billDiscount) || 0),
      couponCode: couponInfo?.code ?? "",
      redeemRewardId: selectedReward?.id ?? null,
      taxRatePercent: Number(taxRatePercent) || 0,
      sendReceiptNotification: sendReceiptOnCheckout,
      customReceiptMessage,
      items: cart.map((c) =>
        c.itemType === "product"
          ? {
              itemType: "product" as const,
              productId: c.productId,
              variantId: c.variantId,
              quantity: c.quantity,
            }
          : {
              itemType: "service" as const,
              name: c.name,
              unit: c.unit,
              quantity: c.quantity,
              unitPrice: c.unitPrice,
            }
      ),
    };

    const queueBillLocally = () => {
      const offlineBillNo = `OFFLINE-${idempotencyKey.slice(0, 6).toUpperCase()}`;
      enqueueOfflineBill({
        id: idempotencyKey,
        idempotencyKey,
        createdAt: new Date().toISOString(),
        businessName,
        customerName,
        customerPhone,
        paymentMethod,
        grandTotal,
        payload: billPayload,
      });

      const offlineSummary: SaleHistoryRow = {
        id: idempotencyKey,
        bill_number: offlineBillNo,
        customer_name: customerName || null,
        customer_phone_e164: customerPhone || null,
        subtotal_amount: subtotal,
        discount_amount: discount,
        tax_amount: Math.round(tax * 100) / 100,
        total_amount: grandTotal,
        payment_method: paymentMethod,
        payment_status: "paid",
        sold_at: new Date().toISOString(),
        receipt_delivery_note:
          "Saved Offline — will auto-sync to cloud when internet reconnects",
        sale_items: cart.map((c) => ({
          id: c.key,
          item_type: c.itemType,
          item_name: c.name,
          unit: c.unit,
          quantity: c.quantity,
          unit_price: c.unitPrice,
          line_total: Math.round(c.quantity * c.unitPrice * 100) / 100,
        })),
      };

      setCatalogItems((prev) =>
        prev.map((item) => {
          const soldLine = cart.find(
            (c) => c.itemType === "product" && c.variantId === item.variantId
          );
          if (!soldLine) return item;
          return {
            ...item,
            availableQty: Math.max(
              0,
              Math.round((item.availableQty - soldLine.quantity) * 100) / 100
            ),
          };
        })
      );
      setSales((prev) => [offlineSummary, ...prev]);
      setReceiptSale(offlineSummary);
      setCart([]);
      setCustomerName("");
      setCustomerPhone("");
      setLookupDetails(null);
      setCustomerLookupNote(null);
      setSelectedReward(null);
      setBillDiscount("0");
      setCouponCode("");
      setCouponInfo(null);
      setReferenceNo("");
      setUpiConfirmed(false);
      setShowLargeQr(false);
      setIdempotencyKey(crypto.randomUUID());
      setMessage(
        `Offline Bill ${offlineBillNo} saved for ${formatInr(grandTotal)}. It will auto-sync to Supabase when online.`
      );
    };

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      queueBillLocally();
      setBusy(false);
      return;
    }

    try {
      const res = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(billPayload),
      });

      const data = (await res.json()) as {
        error?: string;
        saleId?: string;
        billNumber?: string;
        totalAmount?: number;
        paidNow?: number;
        dueAmount?: number;
        receiptUrl?: string;
        receiptDelivery?: {
          sent: boolean;
          channel: string;
          statusNote: string;
        } | null;
      };
      if (!res.ok) {
        setError(data.error ?? "Billing failed.");
        return;
      }

      const finalTotal = data.totalAmount ?? grandTotal;
      const finalPaid =
        typeof data.paidNow === "number"
          ? data.paidNow
          : paymentMethod === "due"
            ? Math.max(0, Math.min(finalTotal, Number(paidAmountNow) || 0))
            : finalTotal;
      const finalDue =
        typeof data.dueAmount === "number"
          ? data.dueAmount
          : Math.max(0, Math.round((finalTotal - finalPaid) * 100) / 100);

      const createdSummary: SaleHistoryRow = {
        id: data.saleId ?? idempotencyKey,
        bill_number: data.billNumber ?? "BILL",
        customer_name: customerName || null,
        customer_phone_e164: customerPhone || null,
        subtotal_amount: subtotal,
        discount_amount: discount,
        tax_amount: Math.round(tax * 100) / 100,
        total_amount: finalTotal,
        paid_amount: finalPaid,
        due_amount: finalDue,
        payment_method: paymentMethod === "due" ? "other" : paymentMethod,
        payment_status: "paid",
        sold_at: new Date().toISOString(),
        receipt_url: data.receiptUrl,
        receipt_delivery_note: data.receiptDelivery?.statusNote,
        sale_items: cart.map((c) => ({
          id: c.key,
          item_type: c.itemType,
          item_name: c.name,
          unit: c.unit,
          quantity: c.quantity,
          unit_price: c.unitPrice,
          line_total: Math.round(c.quantity * c.unitPrice * 100) / 100,
        })),
      };

      // Immediately reflect subtracted stock quantities in POS catalog
      setCatalogItems((prev) =>
        prev.map((item) => {
          const soldLine = cart.find(
            (c) => c.itemType === "product" && c.variantId === item.variantId
          );
          if (!soldLine) return item;
          return {
            ...item,
            availableQty: Math.max(
              0,
              Math.round((item.availableQty - soldLine.quantity) * 100) / 100
            ),
          };
        })
      );

      setReceiptSale(createdSummary);
      setReceiptNoteDraft(customReceiptMessage);
      setReceiptEmailDraft(customerEmail);
      if (typeof window !== "undefined") {
        const billDue = createdSummary.due_amount ?? 0;
        window.dispatchEvent(
          new CustomEvent("localloop-notify", {
            detail: {
              id: `sale-${createdSummary.id}`,
              title:
                billDue > 0
                  ? `Due Bill ${createdSummary.bill_number} Saved (Due: ${formatInr(billDue)})`
                  : `Bill ${createdSummary.bill_number} Paid (${formatInr(createdSummary.total_amount)})`,
              message:
                data.receiptDelivery?.statusNote ||
                (billDue > 0
                  ? `Added ${formatInr(billDue)} to customer due balance`
                  : `Completed via ${paymentMethod.toUpperCase()}`),
              type: "receipt",
              href: data.receiptUrl || `/receipt/${createdSummary.id}`,
              businessName,
            },
          })
        );
      }
      setCart([]);
      setCustomerName("");
      setCustomerPhone("");
      setCustomerEmail("");
      setCustomReceiptMessage("");
      setLookupDetails(null);
      setCustomerLookupNote(null);
      setSelectedReward(null);
      setBillDiscount("0");
      setCouponCode("");
      setCouponInfo(null);
      setReferenceNo("");
      setPaidAmountNow("0");
      setUpiConfirmed(false);
      setShowLargeQr(false);
      setIdempotencyKey(crypto.randomUUID());
      setDuesRefreshKey((k) => k + 1);
      setMessage(
        (createdSummary.due_amount ?? 0) > 0
          ? `Due Bill ${createdSummary.bill_number} saved for ${formatInr(createdSummary.total_amount)} (Paid now: ${formatInr(createdSummary.paid_amount ?? 0)} · Balance Due: ${formatInr(createdSummary.due_amount ?? 0)}). Added to Customer Due List${data.receiptDelivery?.statusNote ? ` · ${data.receiptDelivery.statusNote}` : ""}.`
          : `Bill ${createdSummary.bill_number} completed for ${formatInr(createdSummary.total_amount)} (${paymentMethod.toUpperCase()}). Inventory deducted${data.receiptDelivery?.statusNote ? ` · ${data.receiptDelivery.statusNote}` : createdSummary.customer_phone_e164 ? " & receipt sent to customer portal" : ""}.`
      );
      await refreshSales();
    } catch {
      queueBillLocally();
    } finally {
      setBusy(false);
    }
  }

  async function handleRefund(e: React.FormEvent) {
    e.preventDefault();
    if (!refundTarget) return;
    setError(null);
    setMessage(null);
    setBusy(true);

    try {
      const res = await fetch(`/api/sales/${refundTarget.id}/refund`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentMethod:
            (refundTarget.payment_method as "cash" | "upi" | "card") || "cash",
          reason: refundReason,
          restock: refundRestock,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Refund failed.");
        return;
      }

      setMessage(`Refund processed for ${refundTarget.bill_number}.`);
      setRefundTarget(null);
      setRefundReason("");
      await refreshSales();
    } catch {
      setError("Network error processing refund.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSendReceipt(
    sale: SaleHistoryRow,
    channels: Array<"sms" | "whatsapp" | "email">,
    overridePhone?: string,
    overrideEmail?: string,
    customMessage?: string
  ) {
    const phoneToUse = (overridePhone ?? sale.customer_phone_e164 ?? "").trim();
    const emailToUse = (overrideEmail ?? receiptEmailDraft ?? "").trim();
    const wantsPhone =
      channels.includes("sms") || channels.includes("whatsapp");
    const wantsEmail = channels.includes("email");

    if (wantsPhone && !wantsEmail && !phoneToUse) {
      setError("Enter a 10-digit customer mobile number to send SMS / WhatsApp.");
      return;
    }
    if (wantsEmail && !emailToUse && !phoneToUse) {
      setError("Enter a customer email address or mobile number first.");
      return;
    }
    setError(null);
    setMessage(null);
    setSendingReceiptId(sale.id);
    try {
      const res = await fetch(`/api/sales/${sale.id}/receipt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channels,
          phone: phoneToUse || undefined,
          email: emailToUse || undefined,
          customMessage: (customMessage ?? receiptNoteDraft).trim() || undefined,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        receiptUrl?: string;
        receiptDelivery?: { statusNote?: string };
      };
      if (!res.ok) {
        setError(json.error ?? "Could not dispatch receipt.");
        return;
      }
      const note = json.receiptDelivery?.statusNote ?? "Receipt dispatched.";
      setMessage(`Receipt for ${sale.bill_number}: ${note}`);
      setReceiptSale((prev) =>
        prev?.id === sale.id
          ? {
              ...prev,
              receipt_url: json.receiptUrl ?? prev.receipt_url,
              receipt_delivery_note: note,
            }
          : prev
      );
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("localloop-notify", {
            detail: {
              id: `receipt-sent-${sale.id}-${Date.now()}`,
              title: `Receipt ${sale.bill_number} Dispatched`,
              message: note,
              type: "receipt",
              href: json.receiptUrl || `/receipt/${sale.id}`,
              businessName,
            },
          })
        );
      }
    } catch {
      setError("Network error sending receipt.");
    } finally {
      setSendingReceiptId(null);
    }
  }

  const filteredItems = catalogItems.filter((item) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      item.productName.toLowerCase().includes(q) ||
      item.variantName.toLowerCase().includes(q) ||
      (item.barcode ?? "").toLowerCase().includes(q) ||
      (item.sku ?? "").toLowerCase().includes(q)
    );
  });

  if (migrationMissing) {
    return (
      <Card className="border-amber-200 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/30">
        <CardContent className="pt-6 pb-6 text-sm text-amber-900 dark:text-amber-200">
          Phase 5 sales tables are not installed yet. Run{" "}
          <code>supabase/migrations/0005_phase5_sales_billing.sql</code> in your
          Supabase SQL Editor.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Live Sales KPIs */}
      <div className="no-print grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Today&apos;s Sales
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              <AnimatedCounter value={summary.todaySales} prefix="₹" decimals={0} />
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Monthly Sales
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              <AnimatedCounter value={summary.monthlySales} prefix="₹" decimals={0} />
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Yearly Sales
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              <AnimatedCounter value={summary.yearlySales} prefix="₹" decimals={0} />
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Total Bills
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              <AnimatedCounter value={summary.billCount} />
            </p>
          </CardContent>
        </Card>
      </div>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <Link
            href={`/pos/payment-failed?returnTo=${encodeURIComponent(isOwner ? "/vendor/pos" : "/employee/pos")}&amount=${grandTotal}&business=${encodeURIComponent(businessName)}&reason=${encodeURIComponent(error)}`}
            className="rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            Open Payment Failed / Try Again
          </Link>
        </div>
      )}

      {message && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {/* Printable Receipt Modal/Card */}
      {receiptSale && (
        <Card className="ll-print-receipt border-2 border-indigo-300 bg-white dark:border-purple-500/40 dark:bg-[#100b1a]">
          <CardHeader className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-blue-600/10 via-white to-orange-500/10 dark:border-purple-500/30 dark:from-purple-600/20 dark:via-[#100b1a] dark:to-yellow-400/10">
            <div className="flex items-start gap-2.5">
              <Receipt className="mt-0.5 h-5 w-5 text-blue-600 dark:text-yellow-400" />
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-blue-600 dark:text-yellow-400">
                  Thank You for Shopping With Us!
                </p>
                <h3 className="text-base font-extrabold">
                  {businessName} · Bill #{receiptSale.bill_number}
                </h3>
                <p className="text-xs text-slate-500">
                  {new Date(receiptSale.sold_at).toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </p>
              </div>
            </div>
            <div className="no-print flex flex-wrap gap-2">
              {receiptSale.receipt_url && (
                <a
                  href={receiptSale.receipt_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-purple-500/40 dark:bg-[#090611] dark:text-yellow-300 dark:hover:bg-purple-500/15"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Full Digital Invoice
                </a>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => window.print()}
              >
                <Printer className="h-3.5 w-3.5" />
                Print Full Bill
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setReceiptSale(null)}
              >
                Close
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 pt-4 text-xs">
            {/* Multi-channel Dispatcher & Owner Custom Message Editor (hidden in Print) */}
            <div className="no-print space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-purple-500/25 dark:bg-slate-900/50">
              <div className="grid gap-2 sm:grid-cols-2">
                {!receiptSale.customer_phone_e164 ? (
                  <Input
                    type="tel"
                    placeholder="Customer 10-digit mobile"
                    value={receiptPhoneDraft}
                    onChange={(e) => setReceiptPhoneDraft(e.target.value)}
                    className="h-8 text-xs"
                  />
                ) : (
                  <div className="flex items-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium dark:border-slate-800 dark:bg-slate-950">
                    Mobile: {receiptSale.customer_phone_e164}
                  </div>
                )}
                <Input
                  type="email"
                  placeholder="Customer email for receipt (optional)"
                  value={receiptEmailDraft}
                  onChange={(e) => setReceiptEmailDraft(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
              <textarea
                rows={2}
                maxLength={400}
                value={receiptNoteDraft}
                onChange={(e) => setReceiptNoteDraft(e.target.value)}
                placeholder="Write a custom welcoming message or special next-visit offer to include on SMS, WhatsApp & Email..."
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  disabled={
                    sendingReceiptId === receiptSale.id ||
                    (!receiptSale.customer_phone_e164 &&
                      !receiptPhoneDraft.trim() &&
                      !receiptEmailDraft.trim())
                  }
                  onClick={() =>
                    void handleSendReceipt(
                      receiptSale,
                      receiptEmailDraft.trim()
                        ? ["sms", "whatsapp", "email"]
                        : ["sms", "whatsapp"],
                      receiptPhoneDraft || undefined,
                      receiptEmailDraft || undefined,
                      receiptNoteDraft
                    )
                  }
                >
                  <Send className="h-3.5 w-3.5" />
                  {sendingReceiptId === receiptSale.id
                    ? "Sending..."
                    : "Send SMS + WhatsApp + Email"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={
                    sendingReceiptId === receiptSale.id ||
                    (!receiptSale.customer_phone_e164 && !receiptPhoneDraft.trim())
                  }
                  onClick={() =>
                    void handleSendReceipt(
                      receiptSale,
                      ["sms"],
                      receiptPhoneDraft || undefined,
                      undefined,
                      receiptNoteDraft
                    )
                  }
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  SMS Only
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={
                    sendingReceiptId === receiptSale.id ||
                    !receiptEmailDraft.trim()
                  }
                  onClick={() =>
                    void handleSendReceipt(
                      receiptSale,
                      ["email"],
                      undefined,
                      receiptEmailDraft,
                      receiptNoteDraft
                    )
                  }
                >
                  <Mail className="h-3.5 w-3.5" />
                  Email Only
                </Button>
                {(receiptSale.customer_phone_e164 || receiptPhoneDraft.trim()) && (
                  <a
                    href={`https://wa.me/${(receiptSale.customer_phone_e164 || receiptPhoneDraft).replace(/\D/g, "")}?text=${encodeURIComponent(
                      `Thank you for shopping at ${businessName}!\nBill: ${receiptSale.bill_number}\nTotal Paid: ${formatInr(receiptSale.total_amount)} (${receiptSale.payment_method.toUpperCase()})${receiptSale.discount_amount > 0 ? `\nYou Saved: ${formatInr(receiptSale.discount_amount)}` : ""}${receiptNoteDraft.trim() ? `\n\n${receiptNoteDraft.trim()}` : ""}${receiptSale.receipt_url ? `\nView Receipt: ${receiptSale.receipt_url}` : ""}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp App
                  </a>
                )}
              </div>
            </div>

            {receiptSale.receipt_delivery_note && (
              <p className="no-print rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                Receipt Status: {receiptSale.receipt_delivery_note}
              </p>
            )}
            {(receiptSale.customer_name || receiptSale.customer_phone_e164) && (
              <div className="flex flex-wrap justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
                <p className="text-slate-700 dark:text-slate-200">
                  <span className="font-semibold">Billed To:</span>{" "}
                  {receiptSale.customer_name || "Valued Customer"}{" "}
                  {receiptSale.customer_phone_e164
                    ? `(${receiptSale.customer_phone_e164})`
                    : ""}
                </p>
                <p className="font-semibold uppercase text-slate-600 dark:text-slate-300">
                  {(receiptSale.due_amount ?? 0) > 0
                    ? `Due Pending (${formatInr(receiptSale.due_amount ?? 0)})`
                    : `Paid via ${receiptSale.payment_method}`}
                </p>
              </div>
            )}
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-100/80 text-[10px] uppercase text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                  <tr>
                    <th className="px-2.5 py-2">Item</th>
                    <th className="px-2 py-2 text-center">Qty</th>
                    <th className="px-2 py-2 text-right">Rate</th>
                    <th className="px-2.5 py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {receiptSale.sale_items.map((it) => (
                    <tr key={it.id}>
                      <td className="px-2.5 py-2 font-medium">
                        {it.item_name}{" "}
                        <span className="text-[10px] text-slate-500">
                          ({it.unit})
                        </span>
                      </td>
                      <td className="px-2 py-2 text-center">{it.quantity}</td>
                      <td className="px-2 py-2 text-right">
                        {formatInr(it.unit_price)}
                      </td>
                      <td className="px-2.5 py-2 text-right font-semibold">
                        {formatInr(it.line_total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-1 border-t border-slate-200 pt-2 dark:border-slate-800">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatInr(receiptSale.subtotal_amount)}</span>
              </div>
              {receiptSale.discount_amount > 0 && (
                <div className="flex justify-between font-semibold text-emerald-600">
                  <span>Your Savings / Discount</span>
                  <span>-{formatInr(receiptSale.discount_amount)}</span>
                </div>
              )}
              {receiptSale.tax_amount > 0 && (
                <div className="flex justify-between">
                  <span>Tax</span>
                  <span>{formatInr(receiptSale.tax_amount)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-extrabold">
                <span>
                  Grand Total (
                  {(receiptSale.due_amount ?? 0) > 0
                    ? "PAY LATER / DUE"
                    : receiptSale.payment_method.toUpperCase()}
                  )
                </span>
                <span>{formatInr(receiptSale.total_amount)}</span>
              </div>
              {(receiptSale.due_amount ?? 0) > 0 && (
                <div className="space-y-1 rounded-lg border border-amber-300 bg-amber-50/80 px-2.5 py-2 text-xs dark:border-amber-700 dark:bg-amber-950/30">
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-300">
                    <span>Paid So Far</span>
                    <span>{formatInr(receiptSale.paid_amount ?? 0)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-amber-800 dark:text-amber-300">
                    <span>Balance Due</span>
                    <span>{formatInr(receiptSale.due_amount ?? 0)}</span>
                  </div>
                </div>
              )}
            </div>
            {receiptNoteDraft.trim() && (
              <div className="rounded-lg border border-orange-300/70 bg-orange-50/70 px-3 py-2 text-xs text-orange-950 dark:border-yellow-400/40 dark:bg-yellow-400/10 dark:text-yellow-100">
                <strong>Note from {businessName}:</strong>{" "}
                {receiptNoteDraft.trim()}
              </div>
            )}
            <p className="border-t border-dashed border-slate-300 pt-2 text-center text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300">
              Thank you for choosing {businessName}! Powered by LocalLoop
            </p>

            {(receiptSale.payment_method === "upi" ||
              (receiptSale.due_amount ?? 0) > 0) &&
              (ownerQrImage || upiId.trim()) && (
              <div className="flex flex-wrap items-center gap-4 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 dark:border-indigo-900 dark:bg-indigo-950/20">
                {qrMode === "custom" && ownerQrImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={ownerQrImage}
                    alt={`${businessName} merchant QR`}
                    className="h-[120px] w-[120px] rounded-lg border border-slate-200 bg-white object-contain p-1"
                  />
                ) : (
                  <QrCodeImage
                    value={buildUpiPaymentUri({
                      upiId,
                      businessName,
                      amount: receiptSale.total_amount,
                      note: receiptSale.bill_number,
                    })}
                    size={120}
                  />
                )}
                <div className="space-y-1 text-xs">
                  <p className="font-semibold text-indigo-900 dark:text-indigo-200">
                    {qrMode === "custom" && ownerQrImage
                      ? "Business Owner Custom Merchant QR"
                      : "Business Owner UPI Payment QR"}
                  </p>
                  <p className="text-slate-600 dark:text-slate-300">
                    Scan with GPay / PhonePe / Paytm to pay{" "}
                    <span className="font-bold">
                      {formatInr(receiptSale.total_amount)}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Payee: <span className="font-medium">{businessName}</span>
                    {upiId.trim() ? (
                      <>
                        {" "}
                        · UPI ID: <code>{upiId}</code>
                      </>
                    ) : null}
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* POS Workspace */}
      <div className="no-print grid gap-6 lg:grid-cols-12">
        {/* Left: Product Picker + Quick Service */}
        <div className="space-y-4 lg:col-span-7">
          <Card>
            <CardHeader>
              <div className="relative">
                <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search product by name, SKU, or barcode..."
                  className="pl-9"
                />
              </div>
            </CardHeader>
            <CardContent className="grid gap-2.5 sm:grid-cols-2">
              {filteredItems.length === 0 ? (
                <p className="col-span-2 text-xs text-slate-500">
                  No sellable retail stock found. Add stock in Inventory or add
                  a service item below.
                </p>
              ) : (
                filteredItems.slice(0, 24).map((item) => {
                  const effective =
                    item.clearancePrice !== null
                      ? item.clearancePrice
                      : item.sellingPrice;
                  return (
                    <button
                      key={item.variantId}
                      type="button"
                      disabled={item.availableQty <= 0}
                      onClick={() => addProductToCart(item)}
                      className="flex flex-col items-start justify-between rounded-xl border border-slate-200 p-3 text-left transition hover:border-indigo-500 disabled:opacity-50 dark:border-slate-800 cursor-pointer"
                    >
                      <div className="flex w-full items-start justify-between gap-2">
                        <span className="text-sm font-semibold">
                          {item.productName}
                          {item.variantName !== "Standard"
                            ? ` (${item.variantName})`
                            : ""}
                        </span>
                        <span className="text-sm font-bold text-indigo-600">
                          {formatInr(effective)}
                        </span>
                      </div>
                      <div className="mt-1 flex w-full items-center justify-between text-[11px] text-slate-500">
                        <span>
                          Stock: {item.availableQty} {item.unit}
                        </span>
                        {item.clearancePrice !== null && (
                          <Badge variant="warning">Clearance</Badge>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h3 className="text-sm font-semibold">
                Add Service / Custom Item (Salon, Car Wash, Repair)
              </h3>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={addServiceToCart}
                className="grid gap-2 sm:grid-cols-4"
              >
                <Input
                  placeholder="Service name (e.g. Haircut, Foam Wash)"
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  className="sm:col-span-2"
                />
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Price ₹"
                  value={servicePrice}
                  onChange={(e) => setServicePrice(e.target.value)}
                />
                <Button type="submit" variant="outline">
                  <Plus className="h-4 w-4" />
                  Add
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Right: Bill Cart & Checkout */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-indigo-600" />
                <h2 className="font-semibold">Current Bill</h2>
              </div>
              <Badge variant="info">{cart.length} items</Badge>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCheckout} className="space-y-4">
              {cart.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-slate-700">
                  Click any product or add a service item to start billing.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {cart.map((c) => (
                    <div
                      key={c.key}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{c.name}</p>
                        <p className="text-slate-500">
                          {formatInr(c.unitPrice)} / {c.unit}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => updateQty(c.key, c.quantity - 1)}
                          aria-label={`Decrease quantity for ${c.name}`}
                          className="h-8 w-7 px-0"
                        >
                          <Minus className="h-3 w-3" />
                        </Button>
                        <Input
                          type="number"
                          min="0.01"
                          step="any"
                          max={c.itemType === "product" ? c.maxQty : undefined}
                          value={c.quantity}
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw === "") return;
                            updateQty(c.key, Number(raw), false);
                          }}
                          className="h-8 w-14 text-center text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => updateQty(c.key, c.quantity + 1)}
                          aria-label={`Increase quantity for ${c.name}`}
                          className="h-8 w-7 px-0"
                        >
                          <Plus className="h-3 w-3" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => updateQty(c.key, 0)}
                          aria-label={`Remove ${c.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <Input
                    placeholder="Customer name (optional)"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                  />
                  <div className="flex gap-1.5">
                    <Input
                      placeholder="Customer mobile"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleLookupCustomer}
                    >
                      Find
                    </Button>
                  </div>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <Input
                    type="email"
                    placeholder="Customer email (optional)"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                  />
                  <Input
                    placeholder="Custom receipt greeting / offer note (optional)"
                    value={customReceiptMessage}
                    onChange={(e) => setCustomReceiptMessage(e.target.value)}
                  />
                </div>
                {customerLookupNote && (
                  <p className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                    {customerLookupNote}
                  </p>
                )}

                {lookupDetails && (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[11px] dark:border-slate-800 dark:bg-slate-950">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <Badge variant={lookupDetails.isReturning ? "success" : "info"}>
                        {lookupDetails.isReturning
                          ? `Returning (${lookupDetails.totalVisits} visits · ${formatInr(lookupDetails.totalSpent)})`
                          : "New Customer"}
                      </Badge>
                      {lookupDetails.loyaltyCard && (
                        <span className="text-slate-600 dark:text-slate-300">
                          Card: <code>{lookupDetails.loyaltyCard.card_code}</code> ·{" "}
                          {lookupDetails.loyaltyCard.points_balance} pts
                        </span>
                      )}
                    </div>

                    {lookupDetails.availableRewards.length > 0 && (
                      <div className="space-y-1">
                        <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                          Unlocked Rewards Ready to Apply:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {lookupDetails.availableRewards.map((rw) => {
                            const isApplied = selectedReward?.id === rw.id;
                            const estDiscount =
                              rw.reward_type === "fixed_discount"
                                ? rw.reward_value
                                : rw.reward_type === "percentage_discount"
                                  ? Math.round((subtotal * rw.reward_value) / 100)
                                  : 0;
                            return (
                              <Button
                                key={rw.id}
                                type="button"
                                size="sm"
                                variant={isApplied ? "primary" : "outline"}
                                onClick={() =>
                                  setSelectedReward(
                                    isApplied
                                      ? null
                                      : {
                                          id: rw.id,
                                          title: rw.title,
                                          discountAmount: estDiscount,
                                        }
                                  )
                                }
                              >
                                {isApplied
                                  ? `✓ Applied: ${rw.title}`
                                  : `Apply Reward: ${rw.title}`}
                              </Button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {lookupDetails.activeCoupons.length > 0 && (
                      <div className="space-y-1">
                        <p className="font-semibold text-slate-600 dark:text-slate-300">
                          Shop Coupons (1-click apply):
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {lookupDetails.activeCoupons.map((cp) => (
                            <button
                              key={cp.id}
                              type="button"
                              onClick={() => void applyCouponCode(cp.code)}
                              className="rounded-lg border border-indigo-200 bg-white px-2 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-300"
                            >
                              {cp.code} (
                              {cp.discount_type === "percentage"
                                ? `${cp.discount_value}%`
                                : `₹${cp.discount_value}`}{" "}
                              off)
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex gap-1.5">
                  <Input
                    placeholder="Coupon code (optional)"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleApplyCoupon}
                  >
                    Apply
                  </Button>
                </div>
                {couponInfo && (
                  <p className="text-[11px] text-emerald-600">
                    Applied {couponInfo.code} ({couponInfo.title}): -
                    {formatInr(couponInfo.discountAmount)}
                  </p>
                )}
              </div>

              <div className="grid gap-2.5 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-500">
                    Discount ₹
                  </label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={billDiscount}
                    onChange={(e) => setBillDiscount(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-500">Tax %</label>
                  <Input
                    type="number"
                    min="0"
                    max="50"
                    step="0.1"
                    value={taxRatePercent}
                    onChange={(e) => setTaxRatePercent(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-500">Branch</label>
                  <select
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <select
                  value={paymentMethod}
                  onChange={(e) => {
                    setPaymentMethod(e.target.value as typeof paymentMethod);
                    setUpiConfirmed(false);
                    setPaidAmountNow("0");
                  }}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="card">Card</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="due">Pay Later / Due (Udhaar)</option>
                  <option value="other">Other</option>
                </select>
                <Input
                  placeholder="Payment ref / UTR (optional)"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                />
              </div>

              {paymentMethod === "upi" && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 text-xs dark:border-indigo-900 dark:bg-indigo-950/20">
                  {(ownerQrImage || upiId.trim()) && !editingUpi ? (
                    <div className="space-y-2.5">
                      {ownerQrImage && upiId.trim() && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setQrMode("custom")}
                            className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                              qrMode === "custom"
                                ? "bg-indigo-600 text-white"
                                : "border border-indigo-200 bg-white text-indigo-700"
                            }`}
                          >
                            Owner Uploaded QR
                          </button>
                          <button
                            type="button"
                            onClick={() => setQrMode("upi")}
                            className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                              qrMode === "upi"
                                ? "bg-indigo-600 text-white"
                                : "border border-indigo-200 bg-white text-indigo-700"
                            }`}
                          >
                            Dynamic Amount UPI QR
                          </button>
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-3">
                        {qrMode === "custom" && ownerQrImage ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={ownerQrImage}
                            alt={`${businessName} merchant QR`}
                            className="h-[128px] w-[128px] rounded-lg border border-slate-200 bg-white object-contain p-1"
                          />
                        ) : (
                          <QrCodeImage
                            value={buildUpiPaymentUri({
                              upiId,
                              businessName,
                              amount: grandTotal,
                              note: `Bill at ${businessName}`,
                            })}
                            size={128}
                          />
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="font-semibold text-indigo-900 dark:text-indigo-200">
                            Scan Owner QR to Pay {formatInr(grandTotal)}
                          </p>
                          {upiId.trim() && (
                            <p className="truncate text-slate-600 dark:text-slate-300">
                              UPI ID: <code>{upiId}</code>
                            </p>
                          )}
                          <p className="text-[11px] text-slate-500">
                            Customer scans QR to transfer directly to{" "}
                            {businessName}&apos;s bank/UPI account. After checking
                            payment receipt on owner&apos;s phone/soundbox, confirm
                            below or click Payment Failed.
                          </p>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setShowLargeQr((v) => !v)}
                              className="rounded-md bg-indigo-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                            >
                              {showLargeQr
                                ? "Minimize Business QR"
                                : "Open Business QR Code"}
                            </button>
                            {isOwner && (
                              <button
                                type="button"
                                onClick={() => {
                                  setUpiDraft(upiId);
                                  setEditingUpi(true);
                                }}
                                className="text-[11px] font-semibold text-indigo-600 hover:underline"
                              >
                                {upiId.trim() ? "Change UPI ID" : "Add UPI ID"}
                              </button>
                            )}
                            {isOwner && (
                              <Link
                                href="/vendor/settings"
                                className="text-[11px] font-semibold text-slate-600 hover:underline dark:text-slate-300"
                              >
                                Upload QR Image
                              </Link>
                            )}
                          </div>
                          {showLargeQr && (
                            <div className="mt-2 rounded-xl border border-indigo-300 bg-white p-3 text-center dark:border-indigo-700 dark:bg-slate-900">
                              <div className="inline-block">
                                {qrMode === "custom" && ownerQrImage ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={ownerQrImage}
                                    alt={`${businessName} merchant QR`}
                                    className="mx-auto h-[220px] w-[220px] rounded-lg border border-slate-200 bg-white object-contain p-1"
                                  />
                                ) : (
                                  <QrCodeImage
                                    value={buildUpiPaymentUri({
                                      upiId,
                                      businessName,
                                      amount: grandTotal,
                                      note: `Bill at ${businessName}`,
                                    })}
                                    size={220}
                                  />
                                )}
                              </div>
                              <p className="mt-1 text-xs font-bold">
                                Pay {formatInr(grandTotal)} to {businessName}
                              </p>
                              {upiId.trim() && (
                                <p className="text-[11px] text-slate-500">
                                  UPI: {upiId}
                                </p>
                              )}
                            </div>
                          )}
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <label className="flex flex-1 items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900 cursor-pointer dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                              <input
                                type="checkbox"
                                checked={upiConfirmed}
                                onChange={(e) => setUpiConfirmed(e.target.checked)}
                              />
                              Confirm UPI Payment of {formatInr(grandTotal)} Received
                            </label>
                            <Link
                              href={`/pos/payment-failed?returnTo=${encodeURIComponent(isOwner ? "/vendor/pos" : "/employee/pos")}&amount=${grandTotal}&business=${encodeURIComponent(businessName)}&reason=${encodeURIComponent("UPI QR payment failed, timed out, or was not received in merchant account.")}`}
                              className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
                            >
                              Payment Failed
                            </Link>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <p className="font-semibold text-slate-700 dark:text-slate-200">
                        {isOwner
                          ? "Set Business Owner UPI ID or upload a Custom Merchant QR in Settings"
                          : "Business Owner UPI ID / QR is not configured yet (ask owner to add it in Settings)."}
                      </p>
                      {isOwner && (
                        <div className="flex flex-wrap gap-1.5">
                          <Input
                            value={upiDraft}
                            onChange={(e) => setUpiDraft(e.target.value)}
                            placeholder="e.g., yourshop@okaxis"
                            className="h-8 flex-1 text-xs"
                          />
                          <Button
                            type="button"
                            size="sm"
                            disabled={savingUpi}
                            onClick={async () => {
                              setSavingUpi(true);
                              setError(null);
                              try {
                                const res = await fetch("/api/vendor/business", {
                                  method: "PUT",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ upiId: upiDraft }),
                                });
                                const json = await res.json();
                                if (!res.ok) {
                                  setError(json.error ?? "Invalid UPI ID.");
                                } else {
                                  setUpiId(json.upiId);
                                  setEditingUpi(false);
                                  router.refresh();
                                }
                              } finally {
                                setSavingUpi(false);
                              }
                            }}
                          >
                            {savingUpi ? "Saving..." : "Save QR"}
                          </Button>
                          <Link
                            href="/vendor/settings"
                            className="inline-flex h-8 items-center rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Upload QR Image
                          </Link>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {paymentMethod === "due" && (
                <div className="space-y-2.5 rounded-xl border border-amber-300 bg-amber-50/70 p-3 text-xs dark:border-amber-700/60 dark:bg-amber-950/30">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-amber-900 dark:text-amber-200">
                      Pay Later / Regular Customer Due (Udhaar)
                    </span>
                    <Badge variant="warning">
                      Due: {formatInr(Math.max(0, grandTotal - Math.max(0, Math.min(grandTotal, Number(paidAmountNow) || 0))))}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-amber-800 dark:text-amber-300">
                    The bill saves immediately, stock is deducted, and the remaining balance goes into this customer&apos;s Due List so they can check &amp; pay anytime.
                  </p>
                  {!customerName.trim() && !customerPhone.trim() && (
                    <p className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                      Required: Enter customer name or 10-digit mobile number above so we know whose due account to credit.
                    </p>
                  )}
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-amber-900 dark:text-amber-200">
                        Paid Now (₹) — leave 0 for full due
                      </label>
                      <Input
                        type="number"
                        min="0"
                        max={grandTotal}
                        step="0.01"
                        value={paidAmountNow}
                        onChange={(e) => setPaidAmountNow(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-col justify-end rounded-lg border border-amber-200 bg-white/70 px-3 py-2 dark:border-amber-800 dark:bg-slate-900/50">
                      <span className="text-[10px] text-slate-500">Added to Due Balance</span>
                      <span className="text-sm font-bold text-amber-800 dark:text-amber-300">
                        {formatInr(
                          Math.max(
                            0,
                            Math.round(
                              (grandTotal -
                                Math.max(
                                  0,
                                  Math.min(grandTotal, Number(paidAmountNow) || 0)
                                )) *
                                100
                            ) / 100
                          )
                        )}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-1 rounded-xl bg-slate-50 p-3.5 text-xs dark:bg-slate-950">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatInr(subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Discount</span>
                  <span>-{formatInr(discount)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tax</span>
                  <span>{formatInr(tax)}</span>
                </div>
                <div className="flex justify-between pt-1 text-base font-bold">
                  <span>Grand Total</span>
                  <span>{formatInr(grandTotal)}</span>
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={sendReceiptOnCheckout}
                  onChange={(e) => setSendReceiptOnCheckout(e.target.checked)}
                />
                Send SMS &amp; WhatsApp receipt automatically (uncheck to send
                receipt SMS only when needed)
              </label>

              <Button
                type="submit"
                className="w-full"
                disabled={
                  busy ||
                  cart.length === 0 ||
                  (paymentMethod === "upi" &&
                    Boolean(ownerQrImage || upiId.trim()) &&
                    !upiConfirmed) ||
                  (paymentMethod === "due" &&
                    !customerName.trim() &&
                    !customerPhone.trim())
                }
              >
                {busy
                  ? "Generating Bill..."
                  : paymentMethod === "cash"
                    ? `Mark Cash Collected & Complete Bill (${formatInr(grandTotal)})`
                    : paymentMethod === "upi"
                      ? `Confirm UPI Paid & Complete Bill (${formatInr(grandTotal)})`
                      : paymentMethod === "due"
                        ? `Save Due Bill & Add to Due List (${formatInr(Math.max(0, grandTotal - Math.max(0, Math.min(grandTotal, Number(paidAmountNow) || 0))))} due)`
                        : `Complete Bill (${formatInr(grandTotal)})`}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Refund Drawer */}
      {refundTarget && (
        <Card className="border-rose-300 dark:border-rose-800">
          <CardHeader>
            <h3 className="font-semibold">
              Process Refund · {refundTarget.bill_number} (
              {formatInr(refundTarget.total_amount)})
            </h3>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRefund} className="grid gap-3 sm:grid-cols-4">
              <Input
                placeholder="Reason for refund"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                className="sm:col-span-2"
                required
              />
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={refundRestock}
                  onChange={(e) => setRefundRestock(e.target.checked)}
                />
                Restore non-expired items to stock
              </label>
              <div className="flex gap-2">
                <Button type="submit" variant="danger" disabled={busy}>
                  Confirm Refund
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setRefundTarget(null)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Customer Due Amount List (Pay Later / Udhaar) */}
      <CustomerDuesCard
        refreshTrigger={duesRefreshKey}
        onSettled={() => {
          void refreshSales();
        }}
      />

      {/* Recent Bills */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Recent Bills ({sales.length})</h2>
        </CardHeader>
        <CardContent className="space-y-2">
          {sales.length === 0 ? (
            <p className="text-sm text-slate-500">No bills generated yet.</p>
          ) : (
            sales.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{s.bill_number}</span>
                    {(s.due_amount ?? 0) > 0 ? (
                      <Badge variant="warning">
                        DUE {formatInr(s.due_amount ?? 0)}
                      </Badge>
                    ) : (
                      <Badge
                        variant={
                          s.payment_status === "paid" ? "success" : "danger"
                        }
                      >
                        {s.payment_status}
                      </Badge>
                    )}
                    <Badge variant="default">
                      {s.payment_method.toUpperCase()}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500">
                    {s.customer_name || "Walk-in"}
                    {s.customer_phone_e164
                      ? ` (${s.customer_phone_e164})`
                      : ""}{" "}
                    · {new Date(s.sold_at).toLocaleString()}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{formatInr(s.total_amount)}</span>
                  {s.customer_phone_e164 && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={sendingReceiptId === s.id}
                      onClick={() =>
                        void handleSendReceipt(s, ["sms", "whatsapp"])
                      }
                    >
                      <Send className="h-3 w-3" />
                      {sendingReceiptId === s.id ? "..." : "SMS + WA"}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setReceiptSale(s)}
                  >
                    Receipt
                  </Button>
                  {s.payment_status === "paid" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setRefundTarget(s)}
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-rose-500" />
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <AnimatedUndoBanner
        open={Boolean(removedCartUndo)}
        label={removedCartUndo ? `Removed "${removedCartUndo.name}"` : ""}
        onUndo={() => {
          if (removedCartUndo) {
            setCart((prev) =>
              prev.some((c) => c.key === removedCartUndo.key)
                ? prev
                : [...prev, removedCartUndo]
            );
            setRemovedCartUndo(null);
          }
        }}
        onDismiss={() => setRemovedCartUndo(null)}
      />
    </div>
  );
}
