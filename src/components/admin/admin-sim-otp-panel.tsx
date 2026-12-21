"use client";

import { useState } from "react";
import { MessageCircle, RefreshCw, Smartphone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type {
  AutomatedOtpDispatchLog,
  PhoneSimGatewayConfig,
  WhatsAppOtpGatewayConfig,
} from "@/lib/messaging/phone-sim-otp";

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
              zero admin approval required.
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

        {logs.length === 0 ? (
          <p className="rounded-xl border border-dashed border-pink-500/25 p-4 text-center text-[#b198d4]">
            No automated OTP dispatches recorded yet. Every user OTP fires
            automatically without waiting for Super Admin action.
          </p>
        ) : (
          <div className="space-y-2">
            {logs.map((log) => (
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
                  {new Date(log.createdAt).toLocaleTimeString("en-IN")}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
