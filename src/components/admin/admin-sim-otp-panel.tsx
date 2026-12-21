"use client";

import { useState } from "react";
import {
  Check,
  MessageCircle,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type {
  PhoneSimGatewayConfig,
  SimOtpOutboxItem,
} from "@/lib/messaging/phone-sim-otp";

export function AdminSimOtpPanel({
  initialGateway,
  initialItems,
}: {
  initialGateway: PhoneSimGatewayConfig;
  initialItems: SimOtpOutboxItem[];
}) {
  const [gateway, setGateway] = useState(initialGateway);
  const [items, setItems] = useState(initialItems);
  const [busy, setBusy] = useState(false);

  async function refreshOutbox() {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/sim-otp");
      const json = (await res.json()) as {
        gateway?: PhoneSimGatewayConfig;
        items?: SimOtpOutboxItem[];
      };
      if (json.gateway) setGateway(json.gateway);
      if (json.items) setItems(json.items);
    } finally {
      setBusy(false);
    }
  }

  async function handleAction(id: string, action: "mark_sent" | "delete") {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/sim-otp", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      const json = (await res.json()) as { items?: SimOtpOutboxItem[] };
      if (json.items) setItems(json.items);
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
              Free Phone SIM OTP Gateway ({gateway.senderPhone})
            </h2>
            <p className="text-xs text-[#c9b8df]">
              Send 6-digit Signup, Login &amp; Password Reset OTPs directly from
              your own mobile number — ₹0 DLT required.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={gateway.isConfigured ? "success" : "warning"}>
            {gateway.isConfigured
              ? `Auto SMS Active (${gateway.provider})`
              : "1-Tap Manual SIM Outbox (Connect sms-gate.app for auto)"}
          </Badge>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void refreshOutbox()}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 text-xs">
        {!gateway.isConfigured && (
          <div className="rounded-xl border border-pink-500/25 bg-[#120420] p-3 text-[#dfd2f2]">
            <p className="font-semibold text-white">
              Want automatic hands-free SMS from {gateway.senderPhone}?
            </p>
            <p className="mt-1 text-[11px] text-[#b198d4]">
              Install the free open-source <strong>SMSGate</strong> Android app
              (<code>sms-gate.app</code>) on phone <strong>8919655002</strong>,
              enable Cloud Server, and add{" "}
              <code>SMS_GATEWAY_USERNAME</code> +{" "}
              <code>SMS_GATEWAY_PASSWORD</code> in Vercel Environment Variables.
              Until then, tap <strong>Send SMS</strong> or{" "}
              <strong>Send WhatsApp</strong> below anytime an OTP arrives!
            </p>
          </div>
        )}

        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-pink-500/25 p-4 text-center text-[#b198d4]">
            No active OTP requests in the queue right now.
          </p>
        ) : (
          <div className="space-y-2">
            {items.map((item) => {
              const digits = item.phoneE164.replace(/\D/g, "");
              const smsHref = `sms:${item.phoneE164}?body=${encodeURIComponent(item.messageText)}`;
              const waHref = `https://wa.me/${digits}?text=${encodeURIComponent(item.messageText)}`;
              return (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-pink-500/25 bg-[#120420] p-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-white">
                        {item.phoneE164}
                      </span>
                      <Badge variant="info">{item.purpose.toUpperCase()}</Badge>
                      <Badge
                        variant={
                          item.status === "queued" ? "warning" : "success"
                        }
                      >
                        {item.status === "auto_sent"
                          ? "Auto-Sent via Phone"
                          : item.status === "manual_sent"
                            ? "Dispatched"
                            : "Ready to Send"}
                      </Badge>
                      <span className="rounded bg-pink-500/20 px-2 py-0.5 font-mono text-xs font-bold text-pink-200">
                        OTP: {item.otp}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#b198d4]">
                      {item.gatewayNote} · Expires{" "}
                      {new Date(item.expiresAt).toLocaleTimeString("en-IN")}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <a
                      href={smsHref}
                      onClick={() => void handleAction(item.id, "mark_sent")}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-gradient-to-r from-[#8e11ba] to-[#e11d74] px-2.5 text-[11px] font-semibold text-white hover:brightness-110"
                    >
                      <Send className="h-3 w-3" />
                      Send SMS (8919655002)
                    </a>
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void handleAction(item.id, "mark_sent")}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-500"
                    >
                      <MessageCircle className="h-3 w-3" />
                      WhatsApp
                    </a>
                    {item.status === "queued" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void handleAction(item.id, "mark_sent")}
                      >
                        <Check className="h-3 w-3" />
                        Mark Sent
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => void handleAction(item.id, "delete")}
                      aria-label="Delete OTP item"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
