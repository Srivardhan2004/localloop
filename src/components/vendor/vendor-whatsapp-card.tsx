"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  KeyRound,
  MessageSquare,
  QrCode,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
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
  const [qrLoading, setQrLoading] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [showPhonePair, setShowPhonePair] = useState(false);
  const [vendorPhone, setVendorPhone] = useState("");
  const [liveConnected, setLiveConnected] = useState(false);
  const [liveUser, setLiveUser] = useState<string | null>(null);

  // Local desktop / mobile fallback config (only shown when cloud bridge URL isn't set on Vercel)
  const [needsLocalSetup, setNeedsLocalSetup] = useState(false);
  const [bridgeUrl, setBridgeUrl] = useState("http://localhost:4040");
  const [bridgeSecretInput, setBridgeSecretInput] = useState("");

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

  function applyState(json: VendorWaState) {
    setData(json);
    setMode(json.config.mode);
    setVendorPhone(json.config.vendorPhoneE164.replace(/^\+91/, ""));
    setCloudPhoneId(json.config.cloudPhoneNumberId);
    setCloudTemplate(json.config.cloudTemplateName);
    setAutoSendReceipts(json.config.autoSendReceipts);
    setRequireConsent(json.config.requireCustomerConsent);
    if (json.config.connectionStatus === "connected") {
      setLiveConnected(true);
      setLiveUser(json.config.connectedJid);
    }
    if (json.qrDataUrl) setQrDataUrl(json.qrDataUrl);
    if (json.pairingCode) setPairingCode(json.pairingCode);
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
        if (!active) return;
        const savedUrl =
          typeof window !== "undefined"
            ? window.localStorage.getItem("ll_wa_bridge_url")
            : null;
        const savedSecret =
          typeof window !== "undefined"
            ? window.localStorage.getItem("ll_wa_bridge_secret")
            : null;
        if (savedUrl) setBridgeUrl(savedUrl);
        if (savedSecret) setBridgeSecretInput(savedSecret);
        if (json) applyState(json);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Poll automatically every 3 seconds while a QR code is visible so scan flips straight to Connected
  useEffect(() => {
    if (!qrDataUrl || liveConnected || !data?.businessId) return;
    const timer = setInterval(async () => {
      try {
        if (data.openWaUrlConfigured) {
          const res = await fetch("/api/vendor/whatsapp?qr=1", {
            cache: "no-store",
          });
          if (res.ok) {
            const json = (await res.json()) as VendorWaState;
            applyState(json);
            if (json.config.connectionStatus === "connected") {
              setQrDataUrl(null);
              setNotice(
                "WhatsApp Connected! Receipts and Offers now go directly from your WhatsApp number."
              );
            }
          }
          return;
        }

        const base = bridgeUrl.trim().replace(/\/+$/, "");
        const headers: Record<string, string> = {};
        if (bridgeSecretInput.trim()) {
          headers["x-api-key"] = bridgeSecretInput.trim();
          headers.Authorization = `Bearer ${bridgeSecretInput.trim()}`;
        }
        const res = await fetch(
          `${base}/api/v1/vendors/${encodeURIComponent(data.businessId)}/status?init=1`,
          { headers }
        );
        if (res.ok) {
          const st = (await res.json()) as {
            connected?: boolean;
            user?: string | null;
            qrDataUrl?: string | null;
          };
          if (st.qrDataUrl) setQrDataUrl(st.qrDataUrl);
          if (st.connected) {
            setLiveConnected(true);
            setLiveUser(st.user ?? null);
            setQrDataUrl(null);
            setNotice(
              "WhatsApp Connected! Receipts and Offers now go directly from your WhatsApp number."
            );
            await fetch("/api/vendor/whatsapp", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "mark_connected",
                connectedJid: st.user ?? null,
              }),
            });
          }
        }
      } catch {
        // Silent retry next tick
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [qrDataUrl, liveConnected, data, bridgeUrl, bridgeSecretInput]);

  async function startQrConnect() {
    if (!data?.businessId) return;
    setQrLoading(true);
    setError(null);
    setNotice(null);

    try {
      // Ensure shop mode is automatically saved as vendor_linked
      await fetch("/api/vendor/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "enable_qr" }),
      });

      // 1. Hosted Cloud Bridge mode (zero URL/secret needed by shopkeeper!)
      if (data.openWaUrlConfigured) {
        const res = await fetch("/api/vendor/whatsapp?qr=1", {
          cache: "no-store",
        });
        const json = (await res.json()) as VendorWaState;
        applyState(json);
        if (json.config.connectionStatus === "connected") {
          setNotice(
            "Your shop WhatsApp is already Connected! Receipts & Offers send from your number automatically."
          );
        } else if (json.qrDataUrl) {
          setNotice(
            "Open WhatsApp (or WhatsApp Business) on your phone → Linked Devices → Link a Device → Scan this QR."
          );
        } else {
          setNotice("Preparing WhatsApp QR code... wait 2 seconds and click Scan QR again.");
        }
        return;
      }

      // 2. Direct Local / Desktop / Mobile Bridge fallback (remember credentials locally)
      if (typeof window !== "undefined") {
        window.localStorage.setItem("ll_wa_bridge_url", bridgeUrl.trim());
        if (bridgeSecretInput.trim()) {
          window.localStorage.setItem(
            "ll_wa_bridge_secret",
            bridgeSecretInput.trim()
          );
        }
      }

      const base = bridgeUrl.trim().replace(/\/+$/, "");
      const headers: Record<string, string> = {};
      if (bridgeSecretInput.trim()) {
        headers["x-api-key"] = bridgeSecretInput.trim();
        headers.Authorization = `Bearer ${bridgeSecretInput.trim()}`;
      }
      const res = await fetch(
        `${base}/api/v1/vendors/${encodeURIComponent(data.businessId)}/status?init=1`,
        { headers }
      );
      if (res.status === 401) {
        setNeedsLocalSetup(true);
        setError("Enter your WhatsApp Bridge Key once below to unlock the QR code.");
        return;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const st = (await res.json()) as {
        connected?: boolean;
        user?: string | null;
        qrDataUrl?: string | null;
      };
      setNeedsLocalSetup(false);
      setLiveConnected(Boolean(st.connected));
      setLiveUser(st.user ?? null);
      setQrDataUrl(st.qrDataUrl ?? null);

      if (st.connected) {
        setNotice(
          "Your shop WhatsApp is Connected! POS receipts & offer messages go straight from your number."
        );
      } else if (st.qrDataUrl) {
        setNotice(
          "Open WhatsApp (or WhatsApp Business) on your phone → Linked Devices → Link a Device → Scan this QR."
        );
      } else {
        setNotice("Starting WhatsApp QR session... tap Generate QR Code again in 2 seconds.");
      }
    } catch {
      setNeedsLocalSetup(true);
      setError(
        "WhatsApp Bridge is not running on this device yet. Start localloop-messaging-bridge (or connect your cloud bridge URL below) and tap Generate QR Code."
      );
    } finally {
      setQrLoading(false);
    }
  }

  async function handlePairPhoneCode() {
    if (!data?.businessId) return;
    setQrLoading(true);
    setError(null);
    setNotice(null);
    try {
      await fetch("/api/vendor/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "enable_qr" }),
      });

      if (data.openWaUrlConfigured) {
        const res = await fetch("/api/vendor/whatsapp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "pair", phone: vendorPhone }),
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error ?? "Could not generate 8-digit code.");
          return;
        }
        setPairingCode(json.code);
        setNotice("Paste this 8-digit code inside WhatsApp → Linked Devices → Link with phone number instead.");
        return;
      }

      const base = bridgeUrl.trim().replace(/\/+$/, "");
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (bridgeSecretInput.trim()) {
        headers["x-api-key"] = bridgeSecretInput.trim();
        headers.Authorization = `Bearer ${bridgeSecretInput.trim()}`;
      }
      const res = await fetch(
        `${base}/api/v1/vendors/${encodeURIComponent(data.businessId)}/pair`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({ phone: vendorPhone }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setNeedsLocalSetup(true);
        setError(json.error ?? "Could not generate 8-digit code (check Bridge Key).");
        return;
      }
      setPairingCode(json.code);
      setNotice("Paste this 8-digit code inside WhatsApp → Linked Devices → Link with phone number instead.");
    } catch {
      setNeedsLocalSetup(true);
      setError("Could not reach WhatsApp Bridge. Check your Bridge URL & Key below.");
    } finally {
      setQrLoading(false);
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
      setNotice("WhatsApp advanced preferences saved.");
      await refreshStatus();
    } catch {
      setError("Network error saving preferences.");
    } finally {
      setSaving(false);
    }
  }

  const isConnected =
    liveConnected ||
    data?.config.connectionStatus === "connected" ||
    (mode === "vendor_cloud_api" && Boolean(data?.config.hasCloudAccessToken));

  return (
    <Card className="border-pink-500/35">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <MessageSquare className="h-5 w-5 text-pink-400" />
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
            Scan once with WhatsApp or WhatsApp Business App — POS bill receipts &amp; customer offer campaigns automatically send from your own shop number.
          </p>
        </div>

        <ExpandingActionButton
          icon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />}
          label="Refresh Status"
          onClick={() => void refreshStatus()}
        />
      </CardHeader>

      <CardContent className="space-y-4 text-xs">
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

        {/* Primary Simple 1-Click QR Experience */}
        {isConnected ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              <div>
                <p className="text-sm font-bold text-emerald-200">
                  Your Shop WhatsApp is Connected &amp; Ready!
                </p>
                <p className="mt-0.5 text-xs text-emerald-100/85">
                  Every POS bill receipt (items, total &amp; loyalty points) and offer campaign sends directly to customers from your own WhatsApp number.
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={qrLoading}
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
                <p className="text-sm font-semibold text-white">
                  Link Your WhatsApp in 2 Easy Steps
                </p>
                <p className="text-[11px] text-[#cbb8e6]">
                  1. Tap <strong>Generate QR Code</strong> &nbsp;·&nbsp; 2. Scan with <strong>WhatsApp → Linked Devices → Link a Device</strong>
                </p>
              </div>
              <Button
                type="button"
                disabled={qrLoading || !data}
                onClick={() => void startQrConnect()}
              >
                <QrCode className="h-4 w-4" />
                {qrLoading ? "Loading QR..." : qrDataUrl ? "Refresh QR Code" : "Generate QR Code"}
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
                  Checking for scan automatically... Keep this open for 5 seconds after scanning.
                </p>
              </div>
            )}

            <div className="border-t border-white/10 pt-2">
              <button
                type="button"
                onClick={() => setShowPhonePair((v) => !v)}
                className="text-[11px] font-semibold text-pink-300 hover:underline cursor-pointer"
              >
                {showPhonePair
                  ? "Hide mobile number linking"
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
                    disabled={qrLoading}
                    onClick={() => void handlePairPhoneCode()}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Get 8-Digit Code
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

        {/* Only expanded when local bridge URL/key is needed or owner opens Advanced Options */}
        <ExpandingCard
          title="Advanced Options, Delivery Logs & Meta Cloud API"
          subtitle={`${data?.logs.length ?? 0} recent receipt dispatch log(s)`}
          badge={
            <Badge variant="info">
              <ShieldCheck className="mr-1 h-3 w-3" />
              {mode === "vendor_cloud_api" ? "Cloud API" : "Isolated Shop Session"}
            </Badge>
          }
          defaultOpen={needsLocalSetup}
        >
          <div className="space-y-4">
            <form onSubmit={handleSaveAdvanced} className="space-y-3">
              {!data?.openWaUrlConfigured && (
                <div className="grid gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-medium text-amber-200">
                      Local / Custom Bridge URL
                    </label>
                    <Input
                      placeholder="http://localhost:4040"
                      value={bridgeUrl}
                      onChange={(e) => setBridgeUrl(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-amber-200">
                      Bridge Secret Key
                    </label>
                    <Input
                      type="password"
                      placeholder="WHATSAPP_BRIDGE_SECRET"
                      value={bridgeSecretInput}
                      onChange={(e) => setBridgeSecretInput(e.target.value)}
                    />
                  </div>
                </div>
              )}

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

              <DirectionalSlide slideKey={mode} direction={slideDir}>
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
                      ? `Isolated Vendor Session (${data?.businessId ?? "..."}): customers receive receipts & offers from your own WhatsApp number.`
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
