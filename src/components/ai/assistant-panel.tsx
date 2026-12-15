"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface AssistantMessage {
  id: string;
  question: string;
  answer: string;
  highlights: string[];
  suggestedAction: string | null;
  suggestedHref: string | null;
  engineMode: "grounded_sql" | "gemini_grounded";
  createdAt: string;
}

interface HistoryRow {
  id: string;
  question: string;
  intent: string;
  answer: string;
  engine_mode: string;
  created_at: string;
}

export function AssistantPanel() {
  const [businessName, setBusinessName] = useState("Your Business");
  const [prompts, setPrompts] = useState<string[]>([]);
  const [llmConfigured, setLlmConfigured] = useState(false);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(true);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/ai/assistant");
        const json = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(json.error ?? "Failed to initialize AI assistant.");
        } else {
          setBusinessName(json.businessName ?? "Your Business");
          setPrompts(json.prompts ?? []);
          setLlmConfigured(Boolean(json.llmConfigured));
          setHistory(json.history ?? []);
        }
      } catch {
        if (active) setError("Network error loading AI assistant.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function askQuestion(promptText: string) {
    const trimmed = promptText.trim();
    if (!trimmed || asking) return;
    setAsking(true);
    setError(null);

    try {
      const res = await fetch("/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed }),
      });
      const json = await res.json();
      if (!res.ok || !json.reply) {
        setError(json.error ?? "Failed to get answer.");
      } else {
        setMessages((prev) => [
          {
            id: crypto.randomUUID(),
            question: trimmed,
            answer: json.reply.answer,
            highlights: json.reply.highlights ?? [],
            suggestedAction: json.reply.suggestedAction ?? null,
            suggestedHref: json.reply.suggestedHref ?? null,
            engineMode: json.engineMode ?? "grounded_sql",
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ]);
        setQuestion("");
      }
    } catch {
      setError("Network error querying assistant.");
    } finally {
      setAsking(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void askQuestion(question);
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-slate-500">
          Connecting AI Business Assistant to your business records...
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="border-indigo-200 bg-indigo-50/40 dark:border-indigo-900 dark:bg-indigo-950/20">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
            <div>
              <p className="text-sm font-semibold">
                Grounded Strictly in {businessName}&apos;s Recorded Data
              </p>
              <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                Answers are calculated exclusively from your own business&apos;s
                inventory, expiry batches, purchases, sales, expenses, CRM, and
                coupons — never from invented numbers or other businesses.
              </p>
            </div>
          </div>
          <Badge variant="info">
            {llmConfigured ? "Gemini Grounded Mode" : "Verified SQL Fact Engine"}
          </Badge>
        </CardContent>
      </Card>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Ask Form & Quick Chips */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            <h2 className="font-semibold">Ask LocalLoop AI About Your Business</h2>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleSubmit} className="flex flex-wrap gap-2">
            <Input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask in plain English, e.g., Which products are about to expire?"
              className="flex-1 min-w-[240px]"
            />
            <Button type="submit" disabled={asking || !question.trim()}>
              <Send className="h-4 w-4" />
              {asking ? "Analyzing..." : "Ask Assistant"}
            </Button>
          </form>

          <div className="flex flex-wrap gap-2">
            {prompts.map((p) => (
              <button
                key={p}
                type="button"
                disabled={asking}
                onClick={() => void askQuestion(p)}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
              >
                {p}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Active Session Answers */}
      {messages.length > 0 && (
        <div className="space-y-4">
          {messages.map((m) => (
            <Card key={m.id}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-indigo-700 dark:text-indigo-300">
                    &ldquo;{m.question}&rdquo;
                  </p>
                  <Badge variant="default">
                    {m.engineMode === "gemini_grounded"
                      ? "Gemini Grounded"
                      : "Verified Data"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex items-start gap-2.5">
                  <Bot className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
                  <p className="leading-relaxed text-slate-800 dark:text-slate-100">
                    {m.answer}
                  </p>
                </div>

                {m.highlights.length > 0 && (
                  <ul className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/50">
                    {m.highlights.map((h) => (
                      <li key={h} className="text-slate-700 dark:text-slate-300">
                        • {h}
                      </li>
                    ))}
                  </ul>
                )}

                {m.suggestedAction && m.suggestedHref && (
                  <div>
                    <Link
                      href={m.suggestedHref}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      {m.suggestedAction}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Past Saved History */}
      {history.length > 0 && (
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Recent Saved Assistant Queries</h2>
          </CardHeader>
          <CardContent className="space-y-2">
            {history.map((h) => (
              <div
                key={h.id}
                className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
              >
                <p className="font-semibold">{h.question}</p>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  {h.answer}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {new Date(h.created_at).toLocaleString()} · {h.engine_mode}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
