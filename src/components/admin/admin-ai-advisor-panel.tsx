"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Compass,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { SupervisorReport } from "@/lib/ai/supervisor";

interface AdminGuideReply {
  id: string;
  question: string;
  answer: string;
  highlights: string[];
  suggestedAction: string | null;
  suggestedHref: string | null;
  engineMode?: string;
  aiModel?: string;
  fallbackReason?: string | null;
}

const ADMIN_GUIDE_PROMPTS = [
  "Explain everything & guide me step by step",
  "Show business details & top performing shops",
  "Show customer details & top spenders",
  "How do I verify subscriptions & UTR payments?",
  "Check SMS, WhatsApp & Offline App status",
  "Show platform MRR, GMV & open support tickets",
];

export function AdminAiAdvisorPanel({
  initialBriefing,
  initialSupervisor,
  compact = false,
}: {
  initialBriefing: {
    answer: string;
    highlights: string[];
  };
  initialSupervisor?: SupervisorReport | null;
  compact?: boolean;
}) {
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supervisor, setSupervisor] = useState<SupervisorReport | null>(
    initialSupervisor ?? null
  );
  const [loadingSup, setLoadingSup] = useState(false);
  const [replies, setReplies] = useState<AdminGuideReply[]>([
    {
      id: "initial-briefing",
      question: "Live Platform Guide & Briefing",
      answer: initialBriefing.answer,
      highlights: initialBriefing.highlights,
      suggestedAction: "Open Custom Client Desk",
      suggestedHref: compact ? "/admin/custom-desk" : "/admin/analytics",
      engineMode: initialSupervisor?.geminiConfigured ? "gemini_grounded" : "grounded_sql",
      aiModel: initialSupervisor?.aiEngineLabel ?? "grounded_sql",
    },
  ]);

  async function refreshSupervisor() {
    setLoadingSup(true);
    try {
      const res = await fetch("/api/admin/supervisor", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        if (json.report) setSupervisor(json.report);
      }
    } finally {
      setLoadingSup(false);
    }
  }

  async function askAdminAi(promptText: string) {
    const trimmed = promptText.trim();
    if (!trimmed || asking) return;
    setAsking(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed, role: "super_admin" }),
      });
      const json = await res.json();
      if (!res.ok || !json.reply) {
        setError(json.error ?? "Could not fetch Super Admin AI guidance.");
        return;
      }
      setReplies((prev) => [
        {
          id: crypto.randomUUID(),
          question: trimmed,
          answer: json.reply.answer,
          highlights: json.reply.highlights ?? [],
          suggestedAction: json.reply.suggestedAction ?? null,
          suggestedHref: json.reply.suggestedHref ?? null,
          engineMode: json.engineMode ?? "grounded_sql",
          aiModel: json.aiModel ?? "grounded_sql",
          fallbackReason: json.fallbackReason ?? null,
        },
        ...prev,
      ]);
      setQuestion("");
    } catch {
      setError("Network error reaching Super Admin AI Advisor.");
    } finally {
      setAsking(false);
    }
  }

  return (
    <div className="space-y-4">
      {!compact && supervisor && (
        <Card className="border-pink-500/35">
          <CardHeader className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-white">
                  24/7 AI App Supervisor &amp; Health Monitor
                </h2>
                <Badge
                  variant={
                    supervisor.overallStatus === "healthy"
                      ? "success"
                      : supervisor.overallStatus === "warning"
                        ? "warning"
                        : "danger"
                  }
                >
                  {supervisor.aiEngineLabel}
                </Badge>
              </div>
              <p className="text-xs text-[#c9b8df]">
                Supervises database, AI model connectivity, SMS/WhatsApp OTP &amp; receipt queues, and custom business builds.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={loadingSup}
              onClick={() => void refreshSupervisor()}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingSup ? "animate-spin" : ""}`} />
              Re-Scan App
            </Button>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="grid gap-2.5 md:grid-cols-2 lg:grid-cols-3">
              {supervisor.checks.map((chk) => (
                <div
                  key={chk.id}
                  className="rounded-xl border border-pink-500/20 bg-[#120420] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">{chk.label}</span>
                    {chk.status === "healthy" ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : chk.status === "warning" ? (
                      <AlertTriangle className="h-4 w-4 text-amber-400" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 text-rose-400" />
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-[#cbb8e6]">{chk.detail}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/20 p-3">
                <p className="font-semibold text-emerald-300">
                  What AI Supervisor Can Do Automatically Now
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] text-emerald-100/90">
                  {supervisor.canDoNow.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-amber-500/25 bg-amber-950/20 p-3">
                <p className="font-semibold text-amber-300">
                  What It Cannot Do Alone (Needs You / Antigravity IDE)
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] text-amber-100/90">
                  {supervisor.cannotDoAlone.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="mb-6 border-pink-500/35">
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#8e11ba] via-[#e11d74] to-[#ff5447] text-white shadow-md shadow-pink-600/30">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-white">
                Super Admin AI Guide &amp; Command Advisor
              </h2>
              <Badge variant="info">
                <Sparkles className="mr-1 h-3 w-3" />
                Live Platform Grounded
              </Badge>
            </div>
            <p className="text-xs text-[#c9b8df]">
              Explains businesses, customers, subscriptions, OTP gateways &amp;
              guides you step-by-step across every Super Admin tool.
            </p>
          </div>
        </div>
        {compact && (
          <Link
            href="/admin/assistant"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-pink-500/35 bg-[#120420] px-3 text-xs font-semibold text-pink-200 hover:bg-pink-500/15"
          >
            <Compass className="h-3.5 w-3.5" />
            Full AI Console
          </Link>
        )}
      </CardHeader>

      <CardContent className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {ADMIN_GUIDE_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={asking}
              onClick={() => void askAdminAi(prompt)}
              className="rounded-full border border-pink-500/30 bg-[#120420] px-3 py-1 text-[11px] font-medium text-[#e9dbfc] transition hover:border-pink-400 hover:bg-pink-500/20 disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void askAdminAi(question);
          }}
          className="flex gap-2"
        >
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask AI anything about businesses, customers, plans, SMS/WhatsApp, or how to manage LocalLoop..."
            className="h-9 flex-1 text-xs"
          />
          <Button type="submit" size="sm" disabled={asking || !question.trim()}>
            <Send className="h-3.5 w-3.5" />
            {asking ? "Thinking..." : "Ask Admin AI"}
          </Button>
        </form>

        {error && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-rose-200">
            {error}
          </p>
        )}

        <div className="space-y-3">
          {(compact ? replies.slice(0, 2) : replies).map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-pink-500/25 bg-[#120420] p-3.5 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-pink-300">{item.question}</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {item.engineMode && (
                    <Badge variant="default">
                      {item.engineMode === "gemini_grounded"
                        ? `${item.aiModel || "Gemini"} + Live DB`
                        : "Grounded Live SQL"}
                    </Badge>
                  )}
                </div>
              </div>
              {item.fallbackReason && (
                <p className="text-[10px] text-amber-300/90">
                  Note: {item.fallbackReason} (answered instantaneously using Live SQL Copilot)
                </p>
              )}
              <p className="text-sm leading-relaxed text-[#f6eeff]">
                {item.answer}
              </p>
              {item.highlights.length > 0 && (
                <ul className="space-y-1 pl-4 text-[11px] text-[#cbb8e6] list-disc">
                  {item.highlights.map((h, idx) => (
                    <li key={idx}>{h}</li>
                  ))}
                </ul>
              )}
              {item.suggestedHref && item.suggestedAction && (
                <div className="pt-1">
                  <Link
                    href={item.suggestedHref}
                    className="inline-flex items-center gap-1 font-semibold text-pink-300 hover:text-pink-200 hover:underline"
                  >
                    {item.suggestedAction}
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
    </div>
  );
}
