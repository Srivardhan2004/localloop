"use client";

import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  MessageCircle,
  RefreshCw,
  Search,
  Smartphone,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  filterOtpLogs,
  type SimOtpPurpose,
} from "@/lib/messaging/phone-sim-otp-helpers";
import type {
  AutomatedOtpDispatchLog,
  PhoneSimGatewayConfig,
  WhatsAppOtpGatewayConfig,
} from "@/lib/messaging/phone-sim-otp";

const INITIAL_VISIBLE_COUNT = 3;
const VIEW_MORE_STEP = 20;

export function AdminSimOtpPanel({
  initialGateway,
  initialWhatsappGateway,
  initialLogs,
}: {
  initialGateway: PhoneSimGatewayConfig;
  initialWhatsappGateway: WhatsAppOtpGatewayConfig;
  initialLogs: AutomatedOtpDispatchLog[];
}) {
  const [gateway, setGateway] = useState(initialGateway);
  const [whatsappGateway, setWhatsappGateway] = useState(
    initialWhatsappGateway
  );
  const [logs, setLogs] = useState(initialLogs);
  const [busy, setBusy] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [purposeFilter, setPurposeFilter] = useState<"all" | SimOtpPurpose>(
    "all"
  );
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_COUNT);

  const filteredLogs = useMemo(
    () => filterOtpLogs(logs, searchQuery, purposeFilter),
    [logs, searchQuery, purposeFilter]
  );

  const visibleLogs = useMemo(
    () => filteredLogs.slice(0, visibleCount),
    [filteredLogs, visibleCount]
  );

  const remainingCount = Math.max(0, filteredLogs.length - visibleLogs.length);
  const nextStepCount = Math.min(VIEW_MORE_STEP, remainingCount);

  async function refreshStatus() {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/sim-otp");
      const json = (await res.json()) as {
        gateway?: PhoneSimGatewayConfig;
        whatsappGateway?: WhatsAppOtpGatewayConfig;
        logs?: AutomatedOtpDispatchLog[];
      };
      if (json.gateway) setGateway(json.gateway);
      if (json.whatsappGateway) setWhatsappGateway(json.whatsappGateway);
      if (json.logs) setLogs(json.logs);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mb-6 border-pink-500/35">
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#8e11ba] to-[#e11d74] text-white">
            <Smartphone className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">
              Automatic SMS &amp; WhatsApp OTP Gateways
            </h2>
            <p className="text-xs text-[#c9b8df]">
              100% automated delivery on signup, login &amp; password reset —
              showing last {INITIAL_VISIBLE_COUNT} by default (+{VIEW_MORE_STEP}{" "}
              per load).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={gateway.isConfigured ? "success" : "warning"}>
            {gateway.isConfigured
              ? `SMS Auto-Active (${gateway.provider} · ${gateway.senderPhone})`
              : "SMS Gateway Not Configured"}
          </Badge>
          <Badge variant={whatsappGateway.isConfigured ? "success" : "warning"}>
            <MessageCircle className="mr-1 h-3 w-3" />
            {whatsappGateway.isConfigured
              ? `WhatsApp Auto-Active (${whatsappGateway.label})`
              : "WhatsApp API Not Configured"}
          </Badge>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void refreshStatus()}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 text-xs">
        {!whatsappGateway.isConfigured && (
          <div className="rounded-xl border border-pink-500/25 bg-[#120420] p-3 text-[#dfd2f2]">
            <p className="font-semibold text-white">
              Connect automatic WhatsApp OTP delivery (optional alongside SMS):
            </p>
            <p className="mt-1 text-[11px] text-[#b198d4]">
              Add <code>WHATSAPP_BRIDGE_SECRET</code> (for the free{" "}
              <strong>LocalLoop Background WhatsApp &amp; SMS Agent</strong>),{" "}
              <strong>Meta WhatsApp Cloud API</strong> (
              <code>WHATSAPP_CLOUD_ACCESS_TOKEN</code> +{" "}
              <code>WHATSAPP_CLOUD_PHONE_NUMBER_ID</code>),{" "}
              <strong>MSG91 WhatsApp</strong> (
              <code>MSG91_WHATSAPP_NUMBER</code> +{" "}
              <code>MSG91_WHATSAPP_OTP_TEMPLATE_NAME</code>), or a self-hosted{" "}
              <strong>WhatsApp Gateway Webhook</strong> (
              <code>WHATSAPP_GATEWAY_URL</code>) in Vercel Environment
              Variables so every OTP sends on both SMS &amp; WhatsApp
              simultaneously.
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-pink-500/20 bg-[#120420] p-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#b198d4]" />
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleCount(INITIAL_VISIBLE_COUNT);
              }}
              placeholder="Search phone (e.g. 5002, 1216), LOGIN/RESET, SMS/WhatsApp..."
              className="h-8 pl-8 pr-8 text-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setVisibleCount(INITIAL_VISIBLE_COUNT);
                }}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 -translate-y-1/2 text-[#b198d4] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {(["all", "login", "register", "reset"] as const).map((tab) => (
              <Button
                key={tab}
                type="button"
                size="sm"
                variant={purposeFilter === tab ? "primary" : "outline"}
                onClick={() => {
                  setPurposeFilter(tab);
                  setVisibleCount(INITIAL_VISIBLE_COUNT);
                }}
              >
                {tab === "all"
                  ? "All"
                  : tab.charAt(0).toUpperCase() + tab.slice(1)}
              </Button>
            ))}
          </div>
        </div>

        {visibleLogs.length === 0 ? (
          <p className="rounded-xl border border-dashed border-pink-500/25 p-4 text-center text-[#b198d4]">
            {logs.length === 0
              ? "No automated OTP dispatches recorded yet. Every user OTP fires automatically without waiting for Super Admin action."
              : "No matching OTP or login dispatches found for your search."}
          </p>
        ) : (
          <div className="space-y-2">
            {visibleLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-pink-500/20 bg-[#120420] px-3 py-2.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold text-white">
                    {log.maskedPhone}
                  </span>
                  <Badge variant="info">{log.purpose.toUpperCase()}</Badge>
                  <Badge variant={log.smsSent ? "success" : "default"}>
                    SMS: {log.smsSent ? "Sent" : "Off"}
                  </Badge>
                  <Badge variant={log.whatsappSent ? "success" : "default"}>
                    WhatsApp: {log.whatsappSent ? "Sent" : "Off"}
                  </Badge>
                </div>
                <div className="text-[11px] text-[#b198d4]">
                  {log.statusNote} ·{" "}
                  {new Date(log.createdAt).toLocaleString("en-IN")}
                </div>
              </div>
            ))}
          </div>
        )}

        {filteredLogs.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-pink-500/20 pt-2.5">
            <span className="text-[11px] text-[#b198d4]">
              Showing {visibleLogs.length} of {filteredLogs.length} dispatches
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {visibleCount > INITIAL_VISIBLE_COUNT && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setVisibleCount(INITIAL_VISIBLE_COUNT)}
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                  Show Last {INITIAL_VISIBLE_COUNT}
                </Button>
              )}
              {remainingCount > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() =>
                    setVisibleCount((prev) => prev + VIEW_MORE_STEP)
                  }
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                  View More (+{nextStepCount})
                </Button>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
