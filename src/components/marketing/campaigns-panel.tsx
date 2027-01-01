"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  MailCheck,
  Megaphone,
  QrCode,
  Send,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  renderCampaignMessage,
  type MarketingTemplate,
} from "@/lib/marketing/engine";

interface CampaignRow {
  id: string;
  title: string;
  campaign_type: string;
  channel: string;
  target_segment: string;
  coupon_code: string | null;
  message_body: string;
  status: string;
  eligible_count: number;
  sent_count: number;
  skipped_no_consent_count: number;
  sent_at: string | null;
  created_at: string;
}

interface MessageLogRow {
  id: string;
  customer_name: string;
  phone_e164: string;
  channel: string;
  delivery_status: string;
  provider_note: string | null;
  rendered_message: string;
  sent_at: string;
}

interface CouponOption {
  id: string;
  code: string;
  title: string;
}

interface CampaignsPayload {
  businessName: string;
  campaigns: CampaignRow[];
  logs: MessageLogRow[];
  coupons: CouponOption[];
  templates: MarketingTemplate[];
  usage: {
    usedToday: number;
    dailyLimit: number;
  };
  audienceStats: {
    totalCustomers: number;
    marketingOptIn: number;
    whatsappOptIn: number;
    smsOptIn: number;
    emailOptIn: number;
  };
  msg91Status?: {
    hasAuthKey: boolean;
    smsCampaignConfigured: boolean;
    emailCampaignConfigured: boolean;
    whatsappCampaignConfigured: boolean;
  };
}

export function CampaignsPanel() {
  const [data, setData] = useState<CampaignsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<"compose" | "history" | "logs">("compose");

  // Compose form state
  const [templateKey, setTemplateKey] = useState("");
  const [title, setTitle] = useState("");
  const [campaignType, setCampaignType] = useState("discount_coupon");
  const [channel, setChannel] = useState("in_app");
  const [targetSegment, setTargetSegment] = useState("all_opted_in");
  const [couponId, setCouponId] = useState("");
  const [messageBody, setMessageBody] = useState(
    "Hi {{customer_name}}, visit {{business_name}} this week for special customer savings!{{coupon_suffix}}"
  );
  const [submitting, setSubmitting] = useState(false);

  async function loadData() {
    try {
      const res = await fetch("/api/marketing/campaigns");
      const json = await res.json();
      if (!res.ok) {
        if (json.migrationMissing) setMigrationMissing(true);
        setError(json.error ?? "Failed to load marketing campaigns.");
      } else {
        setMigrationMissing(false);
        setError(null);
        setData(json as CampaignsPayload);
      }
    } catch {
      setError("Network error while loading marketing data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/marketing/campaigns");
        const json = await res.json();
        if (!active) return;
        if (!res.ok) {
          if (json.migrationMissing) setMigrationMissing(true);
          setError(json.error ?? "Failed to load marketing campaigns.");
        } else {
          setMigrationMissing(false);
          setData(json as CampaignsPayload);
        }
      } catch {
        if (active) setError("Network error while loading marketing data.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  function applyTemplate(key: string) {
    setTemplateKey(key);
    const tpl = data?.templates.find((t) => t.key === key);
    if (!tpl) return;
    setTitle(tpl.defaultTitle);
    setCampaignType(tpl.campaignType);
    setMessageBody(tpl.body);
  }

  async function handleSendCampaign(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);

    const selectedCoupon = data?.coupons.find((c) => c.id === couponId);

    try {
      const res = await fetch("/api/marketing/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          campaignType,
          channel,
          targetSegment,
          couponId: couponId || null,
          couponCode: selectedCoupon?.code ?? null,
          templateKey: templateKey || null,
          messageBody,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to launch campaign.");
      } else {
        setNotice(
          `Campaign sent to ${json.sentCount} consented customer(s). ${json.skippedNoConsentCount} skipped due to opt-out. ${json.providerNote}`
        );
        setTitle("");
        setTemplateKey("");
        await loadData();
        setTab("history");
      }
    } catch {
      setError("Network error while sending campaign.");
    } finally {
      setSubmitting(false);
    }
  }

  const selectedCouponCode =
    data?.coupons.find((c) => c.id === couponId)?.code ?? null;
  const previewText = renderCampaignMessage(messageBody, {
    customerName: "Aarav",
    businessName: data?.businessName ?? "Your Shop",
    couponCode: selectedCouponCode,
  });

  if (loading && !data) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-slate-500">
          Loading marketing campaigns & consent audience...
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {migrationMissing && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Phase 9 SQL Migration Required</p>
            <p className="mt-0.5 text-xs">
              Run{" "}
              <code>
                supabase/migrations/0009_phase9_marketing_notifications.sql
              </code>{" "}
              in your Supabase SQL Editor, then refresh this page.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          {error}
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-xs dark:border-purple-500/35 dark:bg-[#100b1a]">
        <span className="text-slate-600 dark:text-[#d8ceeb]">
          <strong className="text-slate-900 dark:text-white">Send offers from your own WhatsApp number:</strong>{" "}
          Scan QR once to connect your WhatsApp or WhatsApp Business App.
        </span>
        <Link
          href="/vendor/settings"
          className="ll-cta-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold"
        >
          <QrCode className="h-3.5 w-3.5" />
          Connect Shop WhatsApp QR
        </Link>
      </div>

      {/* Audience & Quota Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Total CRM Customers</span>
              <Users className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-1 text-2xl font-bold">
              {data?.audienceStats.totalCustomers ?? 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Offers Opted-In</span>
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-1 text-2xl font-bold text-emerald-600">
              {data?.audienceStats.marketingOptIn ?? 0}
            </p>
            <p className="text-[11px] text-slate-500">
              Only consented customers receive offers
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>WhatsApp Opted-In</span>
              <Megaphone className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-1 text-2xl font-bold">
              {data?.audienceStats.whatsappOptIn ?? 0}
            </p>
            <p className="text-[11px] text-slate-500">
              SMS: {data?.audienceStats.smsOptIn ?? 0} · Email:{" "}
              {data?.audienceStats.emailOptIn ?? 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Daily Message Quota</span>
              <MailCheck className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-1 text-2xl font-bold">
              {data?.usage.usedToday ?? 0}{" "}
              <span className="text-sm font-normal text-slate-500">
                / {data?.usage.dailyLimit ?? 500}
              </span>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* MSG91 Gateway Status Banner */}
      {data?.msg91Status && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/50">
          <span className="font-medium text-slate-700 dark:text-slate-200">
            MSG91 v5 Messaging Gateway Status:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={
                data.msg91Status.smsCampaignConfigured ? "success" : "warning"
              }
            >
              SMS:{" "}
              {data.msg91Status.smsCampaignConfigured
                ? "Connected"
                : "Needs Keys"}
            </Badge>
            <Badge
              variant={
                data.msg91Status.emailCampaignConfigured ? "success" : "warning"
              }
            >
              Email:{" "}
              {data.msg91Status.emailCampaignConfigured
                ? "Connected"
                : "Needs Keys"}
            </Badge>
            <Badge
              variant={
                data.msg91Status.whatsappCampaignConfigured
                  ? "success"
                  : "warning"
              }
            >
              WhatsApp:{" "}
              {data.msg91Status.whatsappCampaignConfigured
                ? "Connected"
                : "Needs Keys"}
            </Badge>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={tab === "compose" ? "primary" : "outline"}
          onClick={() => setTab("compose")}
        >
          Compose Campaign
        </Button>
        <Button
          size="sm"
          variant={tab === "history" ? "primary" : "outline"}
          onClick={() => setTab("history")}
        >
          Campaign History ({data?.campaigns.length ?? 0})
        </Button>
        <Button
          size="sm"
          variant={tab === "logs" ? "primary" : "outline"}
          onClick={() => setTab("logs")}
        >
          Delivery Logs ({data?.logs.length ?? 0})
        </Button>
      </div>

      {tab === "compose" && (
        <Card>
          <CardHeader>
            <h2 className="font-semibold">
              Create Consent-Based Offer or Reminder
            </h2>
            <p className="text-xs text-slate-500">
              Customers who opted out are automatically excluded. Every eligible
              recipient receives the offer in their LocalLoop Customer Inbox.
            </p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSendCampaign} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Quick Template (Optional)
                  </label>
                  <select
                    value={templateKey}
                    onChange={(e) => applyTemplate(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="">-- Choose a ready-made template --</option>
                    {(data?.templates ?? []).map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Campaign Title *
                  </label>
                  <Input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Weekend Clearance Offer"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Campaign Type
                  </label>
                  <select
                    value={campaignType}
                    onChange={(e) => setCampaignType(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="discount_coupon">Discount Coupon</option>
                    <option value="festival_offer">Festival Offer</option>
                    <option value="birthday_offer">Birthday Offer</option>
                    <option value="clearance_offer">Clearance Offer</option>
                    <option value="reengagement">
                      Inactive Customer Re-engagement
                    </option>
                    <option value="loyalty_reward">
                      Loyalty Milestone Reminder
                    </option>
                    <option value="appointment_reminder">
                      Appointment Reminder
                    </option>
                    <option value="renewal_reminder">Renewal Reminder</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Delivery Channel
                  </label>
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="all">
                      All Channels (WhatsApp + SMS + Email + Screen Popup)
                    </option>
                    <option value="in_app">
                      LocalLoop Customer Inbox & Screen Popup (Live)
                    </option>
                    <option value="whatsapp">
                      WhatsApp + Customer Inbox
                    </option>
                    <option value="sms">SMS + Customer Inbox</option>
                    <option value="email">Email + Customer Inbox</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Target Customer Segment
                  </label>
                  <select
                    value={targetSegment}
                    onChange={(e) => setTargetSegment(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="all_opted_in">
                      All Consented Customers
                    </option>
                    <option value="inactive">
                      Inactive Customers (30+ days)
                    </option>
                    <option value="returning">Returning Customers</option>
                    <option value="frequent">Frequent (5+ visits)</option>
                    <option value="high_value">High-Value (₹5,000+)</option>
                    <option value="new">New Customers</option>
                    <option value="birthday_month">
                      Customers With Birthday This Month
                    </option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Attach Active Coupon (Optional)
                  </label>
                  <select
                    value={couponId}
                    onChange={(e) => setCouponId(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="">-- No coupon attached --</option>
                    {(data?.coupons ?? []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">
                  Message Template *{" "}
                  <span className="font-normal text-slate-400">
                    (Variables: {"{{customer_name}}"}, {"{{business_name}}"},{" "}
                    {"{{coupon_suffix}}"})
                  </span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={messageBody}
                  onChange={(e) => setMessageBody(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/50">
                <p className="font-semibold text-slate-600 dark:text-slate-300">
                  Live Customer Preview:
                </p>
                <p className="mt-1 text-slate-700 dark:text-slate-200">
                  {previewText}
                </p>
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={submitting || migrationMissing}>
                  <Send className="h-4 w-4" />
                  {submitting
                    ? "Sending to Consented Customers..."
                    : "Send Campaign"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {tab === "history" && (
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Campaign History</h2>
          </CardHeader>
          <CardContent className="space-y-2">
            {(data?.campaigns.length ?? 0) === 0 ? (
              <p className="text-sm text-slate-500">
                No campaigns sent yet. Create your first offer in Compose
                Campaign.
              </p>
            ) : (
              data?.campaigns.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold">{c.title}</p>
                      <Badge variant="info">{c.channel.toUpperCase()}</Badge>
                      <Badge variant="default">
                        {c.target_segment.replaceAll("_", " ")}
                      </Badge>
                      {c.coupon_code && (
                        <Badge variant="success">{c.coupon_code}</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-slate-600 dark:text-slate-400">
                      {c.message_body}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-emerald-600">
                      {c.sent_count} sent
                    </p>
                    <p className="text-slate-500">
                      {c.skipped_no_consent_count} skipped (no consent)
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {new Date(c.sent_at ?? c.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {tab === "logs" && (
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Message Delivery Audit Log</h2>
          </CardHeader>
          <CardContent className="space-y-2">
            {(data?.logs.length ?? 0) === 0 ? (
              <p className="text-sm text-slate-500">
                No message logs recorded yet.
              </p>
            ) : (
              data?.logs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div>
                    <p className="font-semibold">
                      {log.customer_name} ({log.phone_e164})
                    </p>
                    <p className="mt-0.5 text-slate-600 dark:text-slate-400">
                      {log.rendered_message}
                    </p>
                    {log.provider_note && (
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {log.provider_note}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <Badge
                      variant={
                        log.delivery_status === "delivered"
                          ? "success"
                          : "warning"
                      }
                    >
                      {log.delivery_status.replaceAll("_", " ")}
                    </Badge>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {new Date(log.sent_at).toLocaleString()}
                    </p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
