"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Award,
  Bell,
  Heart,
  MapPin,
  QrCode,
  Receipt,
  ShieldCheck,
  Store,
  Ticket,
} from "lucide-react";
import { QrCodeImage } from "@/components/customer/qr-card-svg";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export interface CustomerLoyaltyCardView {
  id: string;
  business_name: string;
  program_name: string;
  program_type: "visit_based" | "points_based" | "spend_milestone";
  reward_title: string;
  target_value: number;
  current_value: number;
  card_code: string;
  qr_token: string;
  available_rewards: Array<{ id: string; title: string }>;
}

export interface CustomerAvailableCoupon {
  id: string;
  business_name: string;
  code: string;
  title: string;
  discount_type: "percentage" | "fixed";
  discount_value: number;
  min_order_amount: number;
}

export interface CustomerShopLink {
  id: string;
  business_id: string;
  business_name: string;
  category_name: string;
  city: string | null;
  total_visits: number;
  total_spent: number;
  last_visit_at: string | null;
  marketing_consent: boolean;
  whatsapp_consent: boolean;
  is_favourite: boolean;
}

export interface CustomerPurchaseRow {
  id: string;
  bill_number: string;
  business_name: string;
  total_amount: number;
  discount_amount: number;
  payment_method: string;
  sold_at: string;
}

export interface CustomerNotificationRow {
  id: string;
  business_id: string;
  customer_link_id: string | null;
  business_name: string;
  notification_type: string;
  title: string;
  body: string;
  coupon_code: string | null;
  is_read: boolean;
  created_at: string;
}

export interface ParticipatingBusiness {
  id: string;
  name: string;
  city: string | null;
  category_name: string;
}

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function CustomerPortalPanel({
  phone,
  referralCode,
  initialLinks,
  loyaltyCards = [],
  availableCoupons = [],
  notifications: initialNotifications = [],
  purchases,
  participatingBusinesses,
}: {
  phone: string | null;
  referralCode: string | null;
  initialLinks: CustomerShopLink[];
  loyaltyCards?: CustomerLoyaltyCardView[];
  availableCoupons?: CustomerAvailableCoupon[];
  notifications?: CustomerNotificationRow[];
  purchases: CustomerPurchaseRow[];
  participatingBusinesses: ParticipatingBusiness[];
}) {
  const router = useRouter();
  const [links, setLinks] = useState<CustomerShopLink[]>(initialLinks);
  const [notifications, setNotifications] = useState<CustomerNotificationRow[]>(
    initialNotifications
  );
  const [activeQrCard, setActiveQrCard] =
    useState<CustomerLoyaltyCardView | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const totalSavings = purchases.reduce(
    (sum, p) => sum + (Number(p.discount_amount) || 0),
    0
  );
  const totalSpent = links.reduce(
    (sum, l) => sum + (Number(l.total_spent) || 0),
    0
  );

  async function togglePref(
    link: CustomerShopLink,
    patch: {
      isFavourite?: boolean;
      marketingConsent?: boolean;
      whatsappConsent?: boolean;
    }
  ) {
    setBusyId(link.id);
    try {
      const res = await fetch("/api/customer/portal", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ linkId: link.id, ...patch }),
      });
      if (res.ok) {
        setLinks((prev) =>
          prev.map((item) =>
            item.id === link.id
              ? {
                  ...item,
                  is_favourite:
                    patch.isFavourite !== undefined
                      ? patch.isFavourite
                      : item.is_favourite,
                  marketing_consent:
                    patch.marketingConsent !== undefined
                      ? patch.marketingConsent
                      : item.marketing_consent,
                  whatsapp_consent:
                    patch.whatsappConsent !== undefined
                      ? patch.whatsappConsent
                      : item.whatsapp_consent,
                }
              : item
          )
        );
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleNotificationAction(
    notif: CustomerNotificationRow,
    action: "mark_read" | "unsubscribe_business"
  ) {
    setBusyId(notif.id);
    try {
      const res = await fetch("/api/customer/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId: notif.id, action }),
      });
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, is_read: true } : n))
        );
        if (action === "unsubscribe_business") {
          setLinks((prev) =>
            prev.map((l) =>
              l.business_id === notif.business_id
                ? { ...l, marketing_consent: false, whatsapp_consent: false }
                : l
            )
          );
        }
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Customer Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Verified Mobile & Referral
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-bold">{phone ?? "Not set"}</p>
            <p className="mt-1 text-xs text-slate-500">
              Code: <code>{referralCode ?? "Pending"}</code>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Connected Businesses
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{links.length}</p>
            <p className="mt-1 text-xs text-slate-500">
              One LocalLoop account across shops
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Total Purchases
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{formatInr(totalSpent)}</p>
            <p className="mt-1 text-xs text-slate-500">
              {purchases.length} bills recorded
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Total Savings
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-emerald-600">
              {formatInr(totalSavings)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Discounts & offers redeemed
            </p>
          </CardContent>
        </Card>
      </div>

      {/* QR Code Modal / Drawer */}
      {activeQrCard && (
        <Card className="border-indigo-300 bg-white dark:border-indigo-700 dark:bg-slate-900">
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold">
                {activeQrCard.business_name} · {activeQrCard.program_name}
              </h2>
              <p className="text-xs text-slate-500">
                Show this QR code at checkout or to staff to earn visits & redeem
                rewards
              </p>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setActiveQrCard(null)}
            >
              Close
            </Button>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-6">
            <QrCodeImage value={activeQrCard.qr_token} size={180} />
            <div className="space-y-2 text-xs">
              <p>
                Card Code:{" "}
                <code className="font-bold text-indigo-600">
                  {activeQrCard.card_code}
                </code>
              </p>
              <p>
                Reward Goal: <strong>{activeQrCard.reward_title}</strong>
              </p>
              <p className="text-slate-500">
                Signed Token (copy for testing):{" "}
                <code className="break-all">{activeQrCard.qr_token}</code>
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Digital Loyalty Cards */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-indigo-600" />
            <h2 className="font-semibold">
              My Digital Loyalty Cards ({loyaltyCards.length})
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Hold cards from multiple shops inside one LocalLoop account
          </p>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {loyaltyCards.length === 0 ? (
            <p className="col-span-2 text-sm text-slate-500">
              Your loyalty cards will appear here as soon as you shop at a
              business with an active loyalty program.
            </p>
          ) : (
            loyaltyCards.map((card) => {
              const pct = Math.min(
                100,
                Math.round((card.current_value / Math.max(1, card.target_value)) * 100)
              );
              return (
                <div
                  key={card.id}
                  className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium text-slate-500">
                        {card.business_name}
                      </p>
                      <h3 className="font-semibold">{card.program_name}</h3>
                    </div>
                    <Badge variant="info">{card.card_code}</Badge>
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-xs">
                      <span>
                        {card.program_type === "visit_based"
                          ? `${card.current_value} / ${card.target_value} visits`
                          : card.program_type === "points_based"
                            ? `${card.current_value} / ${card.target_value} pts`
                            : `₹${card.current_value} / ₹${card.target_value}`}
                      </span>
                      <span className="font-semibold">{pct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-indigo-600"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">
                      Reward: {card.reward_title}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {card.available_rewards.length > 0 ? (
                      <Badge variant="success">
                        {card.available_rewards.length} reward ready!
                      </Badge>
                    ) : (
                      <span className="text-xs text-slate-400">
                        Keep visiting to unlock
                      </span>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setActiveQrCard(card)}
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      Show QR
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Available Coupons */}
      {availableCoupons.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Ticket className="h-4 w-4 text-indigo-600" />
              <h2 className="font-semibold">Available Coupons</h2>
            </div>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {availableCoupons.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-xl border border-dashed border-indigo-300 bg-indigo-50/40 p-3 text-xs dark:border-indigo-800 dark:bg-indigo-950/20"
              >
                <div>
                  <p className="font-semibold">{c.business_name}</p>
                  <p className="text-slate-600 dark:text-slate-300">
                    {c.title} ·{" "}
                    {c.discount_type === "percentage"
                      ? `${c.discount_value}% off`
                      : `₹${c.discount_value} off`}{" "}
                    (Min ₹{c.min_order_amount})
                  </p>
                </div>
                <code className="rounded bg-white px-2 py-1 font-bold text-indigo-600 dark:bg-slate-900">
                  {c.code}
                </code>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* My Connected Shops & Consent Preferences */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-indigo-600" />
            <h2 className="font-semibold">
              My Connected Shops & Notification Consent
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Manage your favourite shops and opt out of promotional offers anytime
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          {links.length === 0 ? (
            <p className="text-sm text-slate-500">
              Share your verified mobile number ({phone}) at any participating
              LocalLoop shop during billing to link your visits automatically.
            </p>
          ) : (
            links.map((link) => (
              <div
                key={link.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4 text-sm dark:border-slate-800"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{link.business_name}</span>
                    <Badge variant="default">{link.category_name}</Badge>
                    {link.is_favourite && <Badge variant="info">Favourite</Badge>}
                  </div>
                  <p className="text-xs text-slate-500">
                    {link.city ?? "Local"} · Visits: {link.total_visits} · Spent:{" "}
                    {formatInr(link.total_spent)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant={link.is_favourite ? "primary" : "outline"}
                    disabled={busyId === link.id}
                    onClick={() =>
                      togglePref(link, { isFavourite: !link.is_favourite })
                    }
                  >
                    <Heart className="h-3.5 w-3.5" />
                    {link.is_favourite ? "Favourited" : "Favourite"}
                  </Button>
                  <Button
                    size="sm"
                    variant={link.marketing_consent ? "secondary" : "outline"}
                    disabled={busyId === link.id}
                    onClick={() =>
                      togglePref(link, {
                        marketingConsent: !link.marketing_consent,
                      })
                    }
                  >
                    {link.marketing_consent
                      ? "Offers: Opted In"
                      : "Offers: Opted Out"}
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Notifications & Offers Inbox */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-indigo-600" />
              <h2 className="font-semibold">My Offers & Notifications Inbox</h2>
            </div>
            {unreadCount > 0 && (
              <Badge variant="info">{unreadCount} unread</Badge>
            )}
          </CardHeader>
          <CardContent className="space-y-2">
            {notifications.length === 0 ? (
              <p className="text-sm text-slate-500">
                No offers or reminders yet. You only receive messages from shops
                where you opted in.
              </p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-xs ${
                    n.is_read
                      ? "border-slate-200 dark:border-slate-800"
                      : "border-indigo-200 bg-indigo-50/50 dark:border-indigo-900/50 dark:bg-indigo-950/20"
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">{n.title}</span>
                      <Badge variant="default">{n.business_name}</Badge>
                      {n.coupon_code && (
                        <Badge variant="success">Code: {n.coupon_code}</Badge>
                      )}
                      {!n.is_read && <Badge variant="info">New</Badge>}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">
                      {n.body}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {new Date(n.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!n.is_read && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === n.id}
                        onClick={() => handleNotificationAction(n, "mark_read")}
                      >
                        Mark Read
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === n.id}
                      onClick={() =>
                        handleNotificationAction(n, "unsubscribe_business")
                      }
                    >
                      Unsubscribe
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Recent Bills */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-indigo-600" />
              <h2 className="font-semibold">My Purchase History</h2>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {purchases.length === 0 ? (
              <p className="text-sm text-slate-500">
                No bills linked to your mobile number yet.
              </p>
            ) : (
              purchases.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div>
                    <p className="font-semibold">
                      {p.business_name} · {p.bill_number}
                    </p>
                    <p className="text-slate-500">
                      {new Date(p.sold_at).toLocaleString()} ·{" "}
                      {p.payment_method.toUpperCase()}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold">
                      {formatInr(p.total_amount)}
                    </p>
                    {p.discount_amount > 0 && (
                      <p className="text-emerald-600">
                        Saved {formatInr(p.discount_amount)}
                      </p>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Participating Businesses */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Store className="h-4 w-4 text-indigo-600" />
              <h2 className="font-semibold">
                Participating LocalLoop Businesses
              </h2>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {participatingBusinesses.length === 0 ? (
              <p className="text-sm text-slate-500">
                No approved businesses listed yet.
              </p>
            ) : (
              participatingBusinesses.map((biz) => (
                <div
                  key={biz.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div>
                    <p className="font-semibold text-sm">{biz.name}</p>
                    <p className="flex items-center gap-1 text-slate-500">
                      <MapPin className="h-3 w-3" />
                      {biz.city ?? "Local"} · {biz.category_name}
                    </p>
                  </div>
                  <Badge variant="success">Approved</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
