"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Bot, Compass, Send, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface AdminGuideReply {
  id: string;
  question: string;
  answer: string;
  highlights: string[];
  suggestedAction: string | null;
  suggestedHref: string | null;
  engineMode?: string;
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
  compact = false,
}: {
  initialBriefing: {
    answer: string;
    highlights: string[];
  };
  compact?: boolean;
}) {
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [replies, setReplies] = useState<AdminGuideReply[]>([
    {
      id: "initial-briefing",
      question: "Live Platform Guide & Briefing",
      answer: initialBriefing.answer,
      highlights: initialBriefing.highlights,
      suggestedAction: "Open Full AI Admin Guide",
      suggestedHref: compact ? "/admin/assistant" : "/admin/analytics",
      engineMode: "grounded_sql",
    },
  ]);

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
                {item.engineMode && (
                  <Badge variant="default">
                    {item.engineMode === "gemini_grounded"
                      ? "Gemini + Live DB"
                      : "Grounded Live SQL"}
                  </Badge>
                )}
              </div>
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
  );
}
