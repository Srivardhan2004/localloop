"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Copy,
  KeyRound,
  MessageSquare,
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
  MorphIcon,
} from "@/components/ui/motion-primitives";
import type {
  VendorWhatsAppMode,
  WhatsAppDeliveryLog,
} from "@/lib/whatsapp/multi-tenant";

interface VendorWaState {
  businessId: string;
  businessName: string;
  openWaUrlConfigured: boolean;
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
  const [mode, setMode] = useState<VendorWhatsAppMode>("platform_bridge");
  const [slideDir, setSlideDir] = useState<"left" | "right">("right");
  const [vendorPhone, setVendorPhone] = useState("");
  const [cloudPhoneId, setCloudPhoneId] = useState("");
  const [cloudToken, setCloudToken] = useState("");
  const [cloudTemplate, setCloudTemplate] = useState("");
  const [autoSendReceipts, setAutoSendReceipts] = useState(true);
  const [requireConsent, setRequireConsent] = useState(false);

  const [saving, setSaving] = useState(false);
  const [pairingBusy, setPairingBusy] = useState(false);
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [bridgeUrl, setBridgeUrl] = useState("http://localhost:4040");
  const [bridgeSecretInput, setBridgeSecretInput] = useState("");
  const [liveBridgeConnected, setLiveBridgeConnected] = useState(false);
  const [liveBridgeUser, setLiveBridgeUser] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadConfig() {
    setLoading(true);
    try {
      const res = await fetch("/api/vendor/whatsapp", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as VendorWaState;
      setData(json);
      setMode(json.config.mode);
      setVendorPhone(json.config.vendorPhoneE164.replace(/^\+91/, ""));
      setCloudPhoneId(json.config.cloudPhoneNumberId);
      setCloudTemplate(json.config.cloudTemplateName);
      setAutoSendReceipts(json.config.autoSendReceipts);
      setRequireConsent(json.config.requireCustomerConsent);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/vendor/whatsapp", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<VendorWaState>) : null))
      .then((json) => {
        if (!active || !json) return;
        setData(json);
        setMode(json.config.mode);
        setVendorPhone(json.config.vendorPhoneE164.replace(/^\+91/, ""));
        setCloudPhoneId(json.config.cloudPhoneNumberId);
        setCloudTemplate(json.config.cloudTemplateName);
        setAutoSendReceipts(json.config.autoSendReceipts);
        setRequireConsent(json.config.requireCustomerConsent);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSave(e: React.FormEvent) {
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
        setError(json.error ?? "Could not save WhatsApp settings.");
        return;
      }
      setCloudToken("");
      setNotice("Per-shop WhatsApp sender settings saved securely.");
      await loadConfig();
    } catch {
      setError("Network error saving WhatsApp settings.");
    } finally {
      setSaving(false);
    }
  }

  async function pollDirectBridgeQr() {
    if (!data?.businessId) return;
    setPairingBusy(true);
    setError(null);
    setNotice(null);
    try {
      const base = bridgeUrl.trim().replace(/\/+$/, "");
      const headers: Record<string, string> = {};
      if (bridgeSecretInput.trim()) {
        headers["x-api-key"] = bridgeSecretInput.trim();
        headers.Authorization = `Bearer ${bridgeSecretInput.trim()}`;
      }
      // Wake vendor session cleanly via bridge /api/v1/vendors/:vendorId/status
      const res = await fetch(
        `${base}/api/v1/vendors/${encodeURIComponent(data.businessId)}/status?init=1`,
        { headers }
      );
      if (!res.ok) {
        throw new Error(`Bridge returned HTTP ${res.status}`);
      }
      const st = (await res.json()) as {
        connected?: boolean;
        user?: string | null;
        qrDataUrl?: string | null;
        pairingCode?: string | null;
      };
      setLiveBridgeConnected(Boolean(st.connected));
      setLiveBridgeUser(st.user ?? null);
      setQrDataUrl(st.qrDataUrl ?? null);
      if (st.pairingCode) setPairingCode(st.pairingCode);
      setNotice(
        st.connected
          ? `Connected on WhatsApp (${st.user || vendorPhone})! Receipts & Offers will send from your shop number.`
          : st.qrDataUrl
            ? "Scan this QR code in WhatsApp (or WhatsApp Business) → Linked Devices → Link a Device."
            : "Initializing WhatsApp QR session on your Central Backend... click Check / Refresh QR in 2 seconds."
      );
    } catch {
      setError(
        `Could not reach Central WhatsApp Backend at ${bridgeUrl}. Start localloop-messaging-bridge on your Desktop or Mobile (Termux) and retry.`
      );
    } finally {
      setPairingBusy(false);
    }
  }

  async function handleRequestPairing() {
    setPairingBusy(true);
    setError(null);
    setNotice(null);
    try {
      // 1. Try Vercel-configured cloud bridge first if OPENWA_API_URL exists
      if (data?.openWaUrlConfigured) {
        const res = await fetch("/api/vendor/whatsapp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: vendorPhone }),
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error ?? "Failed to generate pairing code.");
          return;
        }
        setPairingCode(json.code);
        setNotice("Enter this 8-digit code inside WhatsApp (or WhatsApp Business) -> Linked Devices -> Link with phone number instead.");
        return;
      }

      // 2. Otherwise connect directly from browser to Vendor's Desktop / Mobile Bridge
      if (!data?.businessId) return;
      const base = bridgeUrl.trim().replace(/\/+$/, "");
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (bridgeSecretInput.trim()) {
        headers["x-api-key"] = bridgeSecretInput.trim();
        headers.Authorization = `Bearer ${bridgeSecretInput.trim()}`;
      }
      const directRes = await fetch(
        `${base}/api/v1/vendors/${encodeURIComponent(data.businessId)}/pair`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({ phone: vendorPhone }),
        }
      );
      const directJson = await directRes.json();
      if (!directRes.ok) {
        setError(directJson.error ?? "Bridge pairing failed (check Bridge Secret if set).");
        return;
      }
      setPairingCode(directJson.code);
      setNotice("Enter this 8-digit code inside WhatsApp (or WhatsApp Business) → Linked Devices → Link with phone number instead.");
    } catch {
      setError(
        `Could not reach Central WhatsApp Backend at ${bridgeUrl}. Start localloop-messaging-bridge on Desktop/Mobile first.`
      );
    } finally {
      setPairingBusy(false);
    }
  }

  return (
    <Card className="border-pink-500/30">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <MessageSquare className="h-4 w-4 text-pink-400" />
            <h2 className="font-semibold">
              Multi-Tenant Vendor WhatsApp Automation
            </h2>
            {data && (
              <Badge
                variant={
                  liveBridgeConnected ||
                  data.config.connectionStatus === "connected" ||
                  data.config.hasCloudAccessToken
                    ? "success"
                    : "warning"
                }
              >
                {mode === "vendor_cloud_api" && data.config.hasCloudAccessToken
                  ? "Cloud API Ready"
                  : liveBridgeConnected || data.config.connectionStatus === "connected"
                    ? `Connected${liveBridgeUser ? ` (${liveBridgeUser.split(":")[0]})` : ""}`
                    : mode === "platform_bridge"
                      ? "Platform Default"
                      : "Needs Linking"}
              </Badge>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Keep your shop&apos;s WhatsApp connected continuously so every POS bill receipt transfers from your own business number — completely isolated from other vendors.
          </p>
        </div>

        <ExpandingActionButton
          icon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />}
          label="Refresh Status"
          onClick={() => void loadConfig()}
        />
      </CardHeader>

      <CardContent className="space-y-4 text-xs">
        {error && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-rose-200">
            {error}
          </p>
        )}
        {notice && (
          <p className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-emerald-200">
            {notice}
          </p>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <AnimatedTabBar
            activeTab={mode}
            onChange={(next, dir) => {
              setMode(next);
              setSlideDir(dir);
            }}
            tabs={[
              { id: "platform_bridge", label: "Platform Default" },
              { id: "vendor_linked", label: "Option A: Own WhatsApp (₹0)" },
              { id: "vendor_cloud_api", label: "Option B: Meta Cloud API" },
            ]}
          />

          <DirectionalSlide slideKey={mode} direction={slideDir}>
            {mode === "vendor_linked" ? (
              <div className="space-y-3 rounded-xl border border-pink-500/25 bg-[#120420] p-3.5">
                <p className="font-semibold text-white">
                  Option A · Connect Your Own WhatsApp or WhatsApp Business App (₹0)
                </p>
                <p className="text-[#cbb8e6]">
                  Works with both <strong>WhatsApp Business App</strong> &amp; <strong>Normal WhatsApp</strong>! Your device stays connected idle on your Desktop/Mobile Central WhatsApp Backend (Vendor ID:{" "}
                  <code className="text-pink-300">{data?.businessId || "..."}</code>).
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-medium text-[#dfd2f2]">
                      Central Bridge URL (Desktop / Mobile)
                    </label>
                    <Input
                      placeholder="http://localhost:4040"
                      value={bridgeUrl}
                      onChange={(e) => setBridgeUrl(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-[#dfd2f2]">
                      Bridge Secret / API Key
                    </label>
                    <Input
                      type="password"
                      placeholder="WHATSAPP_BRIDGE_SECRET"
                      value={bridgeSecretInput}
                      onChange={(e) => setBridgeSecretInput(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-[#dfd2f2]">
                      Shop&apos;s WhatsApp Mobile Number
                    </label>
                    <Input
                      type="tel"
                      placeholder="10-digit WhatsApp number"
                      value={vendorPhone}
                      onChange={(e) => setVendorPhone(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={pairingBusy}
                      onClick={() => void handleRequestPairing()}
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      {pairingBusy ? "Generating..." : "8-Digit Code"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={pairingBusy}
                      onClick={() => void pollDirectBridgeQr()}
                    >
                      Check / Show QR
                    </Button>
                    {data?.businessId && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          void navigator.clipboard?.writeText(data.businessId);
                          setCopiedId(true);
                          setTimeout(() => setCopiedId(false), 1800);
                        }}
                      >
                        <MorphIcon
                          morphed={copiedId}
                          idleIcon={<Copy className="h-3.5 w-3.5" />}
                          activeIcon={<CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                        />
                        {copiedId ? "Copied ID" : "Copy ID"}
                      </Button>
                    )}
                  </div>
                </div>
                {qrDataUrl && !liveBridgeConnected && (
                  <div className="flex flex-col items-center rounded-xl border border-pink-500/35 bg-[#19082d] p-4">
                    <p className="mb-2 text-[11px] text-pink-200">
                      Scan with WhatsApp or WhatsApp Business App (Linked Devices):
                    </p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrDataUrl}
                      alt="Vendor WhatsApp QR"
                      data-qr-surface="white"
                      className="h-44 w-44 rounded-xl bg-white p-2"
                    />
                  </div>
                )}
                {pairingCode && (
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 p-3 text-center">
                    <p className="text-[11px] text-emerald-200">
                      WhatsApp → Linked Devices → Link with phone number instead:
                    </p>
                    <p className="mt-1 text-xl font-bold tracking-widest text-emerald-300">
                      {pairingCode}
                    </p>
                  </div>
                )}
              </div>
            ) : mode === "vendor_cloud_api" ? (
              <div className="space-y-3 rounded-xl border border-pink-500/25 bg-[#120420] p-3.5">
                <p className="font-semibold text-white">
                  Option B · Official Meta Cloud API / WhatsApp Coexistence
                </p>
                <p className="text-[#cbb8e6]">
                  Uses Meta&apos;s official WhatsApp Business Platform (zero browser or device needs to stay online 24/7).
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-medium text-[#dfd2f2]">
                      Meta Phone Number ID
                    </label>
                    <Input
                      placeholder="e.g. 429104829104"
                      value={cloudPhoneId}
                      onChange={(e) => setCloudPhoneId(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-[#dfd2f2]">
                      Utility Invoice Template Name (Optional)
                    </label>
                    <Input
                      placeholder="e.g. pos_invoice_receipt"
                      value={cloudTemplate}
                      onChange={(e) => setCloudTemplate(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block font-medium text-[#dfd2f2]">
                      Meta Permanent Access Token{" "}
                      {data?.config.cloudAccessTokenMasked
                        ? `(Saved: ${data.config.cloudAccessTokenMasked})`
                        : ""}
                    </label>
                    <Input
                      type="password"
                      placeholder="Leave blank to keep existing saved token"
                      value={cloudToken}
                      onChange={(e) => setCloudToken(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-white/10 bg-[#120420] p-3.5 text-[#cbb8e6]">
                <Smartphone className="mb-1 inline h-4 w-4 text-pink-400 mr-1.5" />
                Uses LocalLoop&apos;s configured platform gateway &amp; SIM SMS fallback automatically. Switch to <strong>Option A</strong> or <strong>Option B</strong> anytime to send receipts from your own shop&apos;s WhatsApp number.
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
              <span>Only send if customer consented to WhatsApp receipts</span>
            </label>
          </div>

          <Button type="submit" disabled={saving}>
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save Vendor WhatsApp Setup"}
          </Button>
        </form>

        <ExpandingCard
          title="Isolated Receipt Delivery Logs & API Endpoint"
          subtitle={`${data?.logs.length ?? 0} recent vendor WhatsApp bill dispatch record(s) with duplicate billId guard`}
          badge={<Badge variant="info"><ShieldCheck className="mr-1 h-3 w-3" />Multi-Tenant</Badge>}
        >
          <div className="space-y-3">
            <p className="text-[11px] text-[#cbb8e6]">
              ERP Webhook Endpoint: <code className="text-pink-300">POST /api/whatsapp/send-invoice</code> (auto-deduplicated by <code className="text-pink-300">billId</code>).
            </p>
            {(data?.logs.length ?? 0) === 0 ? (
              <p className="text-[11px] text-[#9c84be]">
                No WhatsApp invoices logged for this shop yet. Complete a POS bill with customer mobile to test!
              </p>
            ) : (
              <div className="space-y-1.5 max-h-52 overflow-y-auto">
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
