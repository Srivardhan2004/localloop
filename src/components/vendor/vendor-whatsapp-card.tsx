"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  KeyRound,
  MessageSquare,
  QrCode,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
  WifiOff,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  AnimatedTabBar,
  DirectionalSlide,
  ExpandingActionButton,
  ExpandingCard,
} from "@/components/ui/motion-primitives";
import type {
  VendorWhatsAppMode,
  WhatsAppDeliveryLog,
} from "@/lib/whatsapp/multi-tenant";

interface VendorWaState {
  businessId: string;
  businessName: string;
  openWaUrlConfigured: boolean;
  bridgeReachable?: boolean;
  bridgeLastSeenAt?: string | null;
  qrDataUrl?: string | null;
  pairingCode?: string | null;
  config: {
    mode: VendorWhatsAppMode;
    vendorPhoneE164: string;
    cloudPhoneNumberId: string;
    cloudAccessTokenMasked: string;
    hasCloudAccessToken: boolean;
    cloudTemplateName: string;
    cloudTemplateLang: string;
    autoSendReceipts: boolean;
    requireCustomerConsent: boolean;
    connectionStatus: "connected" | "disconnected" | "pending";
    connectedJid: string | null;
  };
  logs: WhatsAppDeliveryLog[];
}

export function VendorWhatsAppCard() {
  const [data, setData] = useState<VendorWaState | null>(null);
  const [loading, setLoading] = useState(true);
  const [waitingForQr, setWaitingForQr] = useState(false);
  const [waitingForPair, setWaitingForPair] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [showPhonePair, setShowPhonePair] = useState(false);
  const [vendorPhone, setVendorPhone] = useState("");
  const [liveConnected, setLiveConnected] = useState(false);
  const [liveUser, setLiveUser] = useState<string | null>(null);
  const [bridgeOnline, setBridgeOnline] = useState(true);

  // Advanced / Meta Cloud API state
  const [mode, setMode] = useState<VendorWhatsAppMode>("vendor_linked");
  const [slideDir, setSlideDir] = useState<"left" | "right">("right");
  const [cloudPhoneId, setCloudPhoneId] = useState("");
  const [cloudToken, setCloudToken] = useState("");
  const [cloudTemplate, setCloudTemplate] = useState("");
  const [autoSendReceipts, setAutoSendReceipts] = useState(true);
  const [requireConsent, setRequireConsent] = useState(false);
  const [saving, setSaving] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const formInitializedRef = useRef(false);

  function applyState(json: VendorWaState, forceFormSync = false) {
    setData(json);
    if (forceFormSync || !formInitializedRef.current) {
      formInitializedRef.current = true;
      setMode(json.config.mode);
      setVendorPhone(json.config.vendorPhoneE164.replace(/^\+91/, ""));
      setCloudPhoneId(json.config.cloudPhoneNumberId);
      setCloudTemplate(json.config.cloudTemplateName);
      setAutoSendReceipts(json.config.autoSendReceipts);
      setRequireConsent(json.config.requireCustomerConsent);
    }
    setBridgeOnline(Boolean(json.bridgeReachable));

    const isConn = json.config.connectionStatus === "connected";
    setLiveConnected(isConn);
    setLiveUser(json.config.connectedJid);

    if (isConn) {
      setQrDataUrl(null);
      setPairingCode(null);
      setWaitingForQr(false);
      setWaitingForPair(false);
    } else {
      if (json.qrDataUrl) {
        setQrDataUrl(json.qrDataUrl);
        setWaitingForQr(false);
      }
      if (json.pairingCode) {
        setPairingCode(json.pairingCode);
        setWaitingForPair(false);
      }
    }
  }

  async function refreshStatus() {
    setLoading(true);
    try {
      const res = await fetch("/api/vendor/whatsapp", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as VendorWaState;
      applyState(json);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/vendor/whatsapp", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<VendorWaState>) : null))
      .then((json) => {
        if (active && json) applyState(json);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Poll cleanly via HTTPS (Supabase Relay + Cloud Bridge) when generating/scanning QR or pairing code
  useEffect(() => {
    if ((!waitingForQr && !waitingForPair && !qrDataUrl && !pairingCode) || liveConnected) {
      return;
    }
    const timer = setInterval(async () => {
      try {
        // Use ?qr=1 only when actively requesting a QR; use plain status endpoint when awaiting 8-digit pairing code
        const url =
          waitingForPair || (pairingCode && !qrDataUrl)
            ? "/api/vendor/whatsapp"
            : "/api/vendor/whatsapp?qr=1";
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as VendorWaState;
        applyState(json, false);
        if (json.config.connectionStatus === "connected") {
          setNotice(
            "WhatsApp Connected! Receipts and Offers now send directly from your shop number."
          );
        }
      } catch {
        // Retry next tick
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [waitingForQr, waitingForPair, qrDataUrl, pairingCode, liveConnected]);

  async function startQrConnect() {
    setError(null);
    setNotice(null);
    setWaitingForQr(true);
    try {
      await fetch("/api/vendor/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "enable_qr" }),
      });
      const res = await fetch("/api/vendor/whatsapp?qr=1", {
        cache: "no-store",
      });
      const json = (await res.json()) as VendorWaState;
      applyState(json);

      if (json.config.connectionStatus === "connected") {
        setNotice(
          "Your shop WhatsApp is already Connected! POS receipts & offer messages send from your number automatically."
        );
      } else if (json.qrDataUrl) {
        setNotice(
          "Open WhatsApp (or WhatsApp Business) → Linked Devices → Link a Device → Scan this QR code."
        );
      } else if (!json.bridgeReachable) {
        setNotice(
          "Waiting for Central WhatsApp Bridge to come online (run localloop-messaging-bridge on your PC/Server). QR will appear here right away!"
        );
      } else {
        setNotice("Generating your WhatsApp QR code... it will appear in 1-2 seconds.");
      }
    } catch {
      setWaitingForQr(false);
      setError("Network error requesting QR code.");
    }
  }

  async function handlePairPhoneCode() {
    setError(null);
    setNotice(null);
    setWaitingForPair(true);
    try {
      const res = await fetch("/api/vendor/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pair", phone: vendorPhone }),
      });
      const json = await res.json();
      if (!res.ok) {
        setWaitingForPair(false);
        setError(json.error ?? "Could not generate 8-digit code.");
        return;
      }
      if (json.code) {
        setPairingCode(json.code);
        setWaitingForPair(false);
        setNotice(
          "Paste this 8-digit code inside WhatsApp → Linked Devices → Link with phone number instead."
        );
      } else {
        setNotice("Requesting 8-digit pairing code from Central Bridge... it will appear in 1-2 seconds.");
      }
    } catch {
      setWaitingForPair(false);
      setError("Network error requesting 8-digit pairing code.");
    }
  }

  async function handleSaveAdvanced(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/vendor/whatsapp", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          vendorPhoneE164: vendorPhone,
          cloudPhoneNumberId: cloudPhoneId,
          cloudAccessToken: cloudToken,
          cloudTemplateName: cloudTemplate,
          autoSendReceipts,
          requireCustomerConsent: requireConsent,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to save advanced settings.");
        return;
      }
      setCloudToken("");
      setNotice("WhatsApp settings saved.");
      await refreshStatus();
    } catch {
      setError("Network error saving settings.");
    } finally {
      setSaving(false);
    }
  }

  const isConnected =
    liveConnected ||
    (mode === "vendor_cloud_api" && Boolean(data?.config.hasCloudAccessToken));

  return (
    <Card className="border-pink-500/35">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <MessageSquare className="h-5 w-5 text-blue-600 dark:text-yellow-400" />
            <h2 className="text-base font-bold">
              Connect Shop WhatsApp (Scan QR)
            </h2>
            {data && (
              <Badge variant={isConnected ? "success" : "warning"}>
                {isConnected
                  ? `Connected${liveUser ? ` · +${liveUser.split(":")[0]}` : ""}`
                  : "Not Connected"}
              </Badge>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Works on mobile &amp; laptop with WhatsApp or WhatsApp Business App — POS bill receipts &amp; offer campaigns send directly from your shop number.
          </p>
        </div>

        <ExpandingActionButton
          icon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />}
          label="Refresh Status"
          onClick={() => void refreshStatus()}
        />
      </CardHeader>

      <CardContent className="space-y-4 text-xs">
        {!loading && !bridgeOnline && mode !== "vendor_cloud_api" && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-amber-200">
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <p className="font-semibold">Central WhatsApp Bridge is Offline</p>
              <p className="mt-0.5 text-[11px] text-amber-100/85">
                Start <code>localloop-messaging-bridge</code> on your PC/Server/Termux once — then any business owner on mobile or laptop can scan QR right here automatically.
              </p>
            </div>
          </div>
        )}

        {error && (
          <p className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-rose-200">
            {error}
          </p>
        )}
        {notice && (
          <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-emerald-200">
            {notice}
          </p>
        )}

        {isConnected ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              <div>
                <p className="text-sm font-bold text-emerald-200">
                  Your Shop WhatsApp is Connected &amp; Active!
                </p>
                <p className="mt-0.5 text-xs text-emerald-100/85">
                  Every POS bill receipt (items, total &amp; loyalty credits) and offer campaign sends directly to customers from your own WhatsApp number.
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={waitingForQr}
              onClick={() => void startQrConnect()}
            >
              <QrCode className="h-3.5 w-3.5" />
              Re-link QR
            </Button>
          </div>
        ) : (
          <div className="rounded-2xl border border-pink-500/25 bg-[#120420] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Link Your WhatsApp in 2 Easy Steps
                </p>
                <p className="text-[11px] text-slate-600 dark:text-[#d8ceeb]">
                  1. Tap <strong>Generate QR Code</strong> &nbsp;·&nbsp; 2. Scan with{" "}
                  <strong>WhatsApp → Linked Devices → Link a Device</strong>
                </p>
              </div>
              <Button
                type="button"
                disabled={waitingForQr || !data}
                onClick={() => void startQrConnect()}
              >
                <QrCode className="h-4 w-4" />
                {waitingForQr
                  ? "Generating QR..."
                  : qrDataUrl
                    ? "Refresh QR Code"
                    : "Generate QR Code"}
              </Button>
            </div>

            {qrDataUrl && (
              <div className="flex flex-col items-center rounded-xl border border-pink-500/35 bg-[#19082d] p-5 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrDataUrl}
                  alt="Scan WhatsApp QR Code"
                  data-qr-surface="white"
                  className="h-52 w-52 rounded-xl bg-white p-2.5 shadow-lg"
                />
                <p className="mt-2.5 text-xs font-medium text-pink-200">
                  Scan using WhatsApp / WhatsApp Business App. Auto-detecting connection...
                </p>
              </div>
            )}

            <div className="border-t border-white/10 pt-2">
              <button
                type="button"
                onClick={() => setShowPhonePair((v) => !v)}
                className="text-[11px] font-semibold text-blue-600 hover:underline dark:text-yellow-300 cursor-pointer"
              >
                {showPhonePair
                  ? "Hide 8-digit code linking"
                  : "Using the same phone? Link with 8-digit code instead →"}
              </button>

              {showPhonePair && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <Input
                    type="tel"
                    placeholder="Enter 10-digit WhatsApp number"
                    value={vendorPhone}
                    onChange={(e) => setVendorPhone(e.target.value)}
                    className="max-w-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={waitingForPair}
                    onClick={() => void handlePairPhoneCode()}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    {waitingForPair ? "Requesting..." : "Get 8-Digit Code"}
                  </Button>
                  {pairingCode && (
                    <span className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-base font-bold tracking-widest text-emerald-300">
                      {pairingCode}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        <ExpandingCard
          title="Delivery Logs & Advanced Options (Cloud API / Consent)"
          subtitle={`${data?.logs.length ?? 0} recent receipt dispatch log(s)`}
          badge={
            <Badge variant="info">
              <ShieldCheck className="mr-1 h-3 w-3" />
              {mode === "vendor_cloud_api" ? "Cloud API" : "Isolated Shop Session"}
            </Badge>
          }
          defaultOpen={false}
        >
          <div className="space-y-4">
            <form onSubmit={handleSaveAdvanced} className="space-y-3">
              <AnimatedTabBar
                activeTab={mode}
                onChange={(next, dir) => {
                  setMode(next);
                  setSlideDir(dir);
                }}
                tabs={[
                  { id: "vendor_linked", label: "My WhatsApp (Scan QR)" },
                  { id: "vendor_cloud_api", label: "Meta Cloud API" },
                  { id: "platform_bridge", label: "Platform Default" },
                ]}
              />

              <DirectionalSlide slideKey={`${mode}-tab`} direction={slideDir}>
                {mode === "vendor_cloud_api" ? (
                  <div className="grid gap-3 rounded-xl border border-white/10 bg-[#120420] p-3 sm:grid-cols-2">
                    <Input
                      placeholder="Meta Phone Number ID"
                      value={cloudPhoneId}
                      onChange={(e) => setCloudPhoneId(e.target.value)}
                    />
                    <Input
                      placeholder="Utility Template Name (optional)"
                      value={cloudTemplate}
                      onChange={(e) => setCloudTemplate(e.target.value)}
                    />
                    <Input
                      type="password"
                      placeholder={
                        data?.config.cloudAccessTokenMasked
                          ? `Saved (${data.config.cloudAccessTokenMasked}) — leave blank to keep`
                          : "Meta Permanent Access Token"
                      }
                      value={cloudToken}
                      onChange={(e) => setCloudToken(e.target.value)}
                      className="sm:col-span-2"
                    />
                  </div>
                ) : (
                  <div className="rounded-xl border border-white/10 bg-[#120420] p-3 text-[#cbb8e6]">
                    <Smartphone className="mr-1.5 inline h-3.5 w-3.5 text-pink-400" />
                    {mode === "vendor_linked"
                      ? `Isolated Shop Session (${data?.businessId ?? "..."}): customers receive receipts & offers directly from your own WhatsApp.`
                      : "Falls back to LocalLoop's shared platform gateway + SIM SMS."}
                  </div>
                )}
              </DirectionalSlide>

              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoSendReceipts}
                    onChange={(e) => setAutoSendReceipts(e.target.checked)}
                  />
                  <span>Auto-send WhatsApp invoice on POS checkout</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requireConsent}
                    onChange={(e) => setRequireConsent(e.target.checked)}
                  />
                  <span>Require customer WhatsApp consent</span>
                </label>
              </div>

              <Button type="submit" size="sm" disabled={saving}>
                <Save className="h-3.5 w-3.5" />
                {saving ? "Saving..." : "Save Advanced Settings"}
              </Button>
            </form>

            {(data?.logs.length ?? 0) > 0 && (
              <div className="space-y-1.5 max-h-44 overflow-y-auto border-t border-white/10 pt-3">
                <p className="font-semibold text-white">Recent Receipt &amp; Offer Dispatches</p>
                {data?.logs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#120420] px-2.5 py-1.5 text-[11px]"
                  >
                    <div>
                      <span className="font-semibold text-white">{log.billId}</span>{" "}
                      <span className="text-[#cbb8e6]">→ {log.customerPhoneE164}</span>
                      <p className="text-[10px] text-[#9c84be]">{log.providerNote}</p>
                    </div>
                    <Badge
                      variant={
                        log.status === "sent" || log.status === "delivered"
                          ? "success"
                          : log.status === "queued"
                            ? "info"
                            : "warning"
                      }
                    >
                      {log.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        </ExpandingCard>
      </CardContent>
    </Card>
  );
}
