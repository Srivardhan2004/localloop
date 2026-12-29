"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bot,
  PackagePlus,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AppRole } from "@/lib/auth/roles";

interface CopilotMessage {
  id: string;
  question: string;
  answer: string;
  highlights: string[];
  suggestedAction: string | null;
  suggestedHref: string | null;
  aiModel?: string;
}

const ROLE_QUICK_PROMPTS: Record<AppRole, string[]> = {
  business_owner: [
    "What is my estimated gross profit this month?",
    "Which products are about to expire?",
    "Which customers haven't visited in 30 days?",
    "How does billing and payment work?",
  ],
  business_employee: [
    "How do I scan customer loyalty QR?",
    "Which items are low stock or expiring?",
    "How does POS payment recording work?",
  ],
  customer: [
    "What is my reward and where is it applied?",
    "Show my available coupons",
    "How much did I spend and save?",
  ],
  super_admin: [
    "Explain everything & guide me step by step",
    "Show business details & top performing shops",
    "Show customer details & top spenders",
    "What is platform MRR vs vendor GMV?",
    "Check SMS, WhatsApp & Offline App status",
  ],
};

const ROLE_COPILOT_TITLE: Record<AppRole, string> = {
  business_owner: "Owner AI Copilot",
  business_employee: "Staff AI Copilot",
  customer: "Rewards AI Copilot",
  super_admin: "Admin AI Copilot",
};

export function FloatingAiWidget({ role }: { role: AppRole }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<CopilotMessage[]>([]);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Quick product insert drawer inside AI widget (for owner/permitted staff)
  const [showInsertForm, setShowInsertForm] = useState(false);
  const [prodName, setProdName] = useState("");
  const [prodCost, setProdCost] = useState("");
  const [prodMrp, setProdMrp] = useState("");
  const [prodPrice, setProdPrice] = useState("");
  const [prodQty, setProdQty] = useState("");
  const [prodExpiry, setProdExpiry] = useState("");

  async function sendPrompt(text: string) {
    const trimmed = text.trim();
    if (!trimmed || asking) return;
    setAsking(true);
    setError(null);

    try {
      const res = await fetch("/api/ai/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed, role }),
      });
      const json = await res.json();
      if (!res.ok || !json.reply) {
        setError(json.error ?? "Assistant request failed.");
      } else {
        if (json.showQuickInsertForm) {
          setShowInsertForm(true);
        }
        setMessages((prev) => [
          {
            id: crypto.randomUUID(),
            question: trimmed,
            answer: json.reply.answer,
            highlights: json.reply.highlights ?? [],
            suggestedAction: json.reply.suggestedAction ?? null,
            suggestedHref: json.reply.suggestedHref ?? null,
            aiModel: json.aiModel ?? "grounded_sql",
          },
          ...prev,
        ]);
        setQuestion("");
        if (json.mutated) {
          router.refresh();
        }
      }
    } catch {
      setError("Network error reaching AI Copilot.");
    } finally {
      setAsking(false);
    }
  }

  async function submitQuickProduct(e: React.FormEvent) {
    e.preventDefault();
    if (asking) return;
    setAsking(true);
    setError(null);

    try {
      const res = await fetch("/api/ai/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: `Insert product ${prodName}`,
          role,
          structuredProduct: {
            name: prodName,
            purchaseCost: Number(prodCost) || 0,
            mrp: Number(prodMrp) || Number(prodPrice) || 0,
            sellingPrice: Number(prodPrice) || 0,
            qty: Number(prodQty) || 0,
            unit: "pcs",
            expiryDate: prodExpiry.trim() || null,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.reply) {
        setError(json.error ?? "Could not insert product.");
      } else {
        setMessages((prev) => [
          {
            id: crypto.randomUUID(),
            question: `Insert product ${prodName} (Qty ${prodQty})`,
            answer: json.reply.answer,
            highlights: json.reply.highlights ?? [],
            suggestedAction: json.reply.suggestedAction ?? null,
            suggestedHref: json.reply.suggestedHref ?? null,
            aiModel: json.aiModel ?? "grounded_sql",
          },
          ...prev,
        ]);
        setProdName("");
        setProdCost("");
        setProdMrp("");
        setProdPrice("");
        setProdQty("");
        setProdExpiry("");
        setShowInsertForm(false);
        router.refresh();
      }
    } catch {
      setError("Network error inserting product.");
    } finally {
      setAsking(false);
    }
  }

  const canInsert = role === "business_owner" || role === "business_employee";

  return (
    <div className="fixed right-5 bottom-5 z-50 flex flex-col items-end">
      {open && (
        <div className="mb-3 flex max-h-[80vh] w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-2xl shadow-slate-900/15 dark:border-purple-500/40 dark:bg-[#100b1a] dark:shadow-black/70 sm:w-[400px]">
          {/* Header */}
          <div className="ll-cta-primary flex items-center justify-between border-b border-black/10 px-4 py-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4" />
              <span className="text-sm font-semibold">
                {ROLE_COPILOT_TITLE[role]}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1 hover:bg-black/15"
              aria-label="Close AI assistant"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
            {/* Quick chips */}
            <div className="flex flex-wrap gap-1.5">
              {ROLE_QUICK_PROMPTS[role].map((p) => (
                <button
                  key={p}
                  type="button"
                  disabled={asking}
                  onClick={() => void sendPrompt(p)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-left text-[11px] font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {p}
                </button>
              ))}
              {canInsert && (
                <button
                  type="button"
                  onClick={() => setShowInsertForm((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                >
                  <PackagePlus className="h-3 w-3" />
                  {showInsertForm ? "Hide Quick Insert" : "Insert Product"}
                </button>
              )}
            </div>

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                {error}
              </div>
            )}

            {/* Quick Insert Form */}
            {showInsertForm && canInsert && (
              <form
                onSubmit={submitQuickProduct}
                className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 dark:border-indigo-900 dark:bg-indigo-950/20"
              >
                <p className="font-semibold text-indigo-900 dark:text-indigo-200">
                  Quick Insert Product to Inventory
                </p>
                <Input
                  required
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="Product name (e.g. Tata Salt 1kg)"
                  className="h-8 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    required
                    type="number"
                    min={0}
                    step="0.01"
                    value={prodCost}
                    onChange={(e) => setProdCost(e.target.value)}
                    placeholder="Cost (₹)"
                    className="h-8 text-xs"
                  />
                  <Input
                    required
                    type="number"
                    min={0}
                    step="0.01"
                    value={prodMrp}
                    onChange={(e) => setProdMrp(e.target.value)}
                    placeholder="MRP (₹)"
                    className="h-8 text-xs"
                  />
                  <Input
                    required
                    type="number"
                    min={0}
                    step="0.01"
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    placeholder="Selling Price (₹)"
                    className="h-8 text-xs"
                  />
                  <Input
                    required
                    type="number"
                    min={0}
                    step="0.01"
                    value={prodQty}
                    onChange={(e) => setProdQty(e.target.value)}
                    placeholder="Qty"
                    className="h-8 text-xs"
                  />
                </div>
                <Input
                  type="date"
                  value={prodExpiry}
                  onChange={(e) => setProdExpiry(e.target.value)}
                  className="h-8 text-xs"
                />
                <Button type="submit" size="sm" className="w-full" disabled={asking}>
                  {asking ? "Saving..." : "Insert into Inventory"}
                </Button>
              </form>
            )}

            {/* Answers */}
            {messages.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-slate-500 dark:border-slate-800">
                <p className="font-medium text-slate-700 dark:text-slate-200">
                  Ask anything about your dashboard!
                </p>
                <p className="mt-1 text-[11px]">
                  {role === "business_owner"
                    ? 'Ask about profit, expiry, or type "insert product Tata Salt 1kg cost 20 mrp 28 price 25 qty 30".'
                    : role === "customer"
                      ? 'Ask "What is my reward and where is it applied?" or check your coupons.'
                      : role === "business_employee"
                        ? "Ask how POS billing works, QR scanning, or check low-stock alerts."
                        : "Ask about pending business approvals, GMV vs MRR, or support tickets."}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className="space-y-1.5 rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-indigo-700 dark:text-indigo-300">
                        &ldquo;{m.question}&rdquo;
                      </p>
                      {m.aiModel && (
                        <Badge variant="default" className="text-[10px]">
                          {m.aiModel}
                        </Badge>
                      )}
                    </div>
                    <p className="leading-relaxed text-slate-800 dark:text-slate-100">
                      {m.answer}
                    </p>
                    {m.highlights.length > 0 && (
                      <ul className="space-y-0.5 rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                        {m.highlights.map((h) => (
                          <li key={h}>• {h}</li>
                        ))}
                      </ul>
                    )}
                    {m.suggestedAction && m.suggestedHref && (
                      <Link
                        href={m.suggestedHref}
                        onClick={() => setOpen(false)}
                        className="inline-flex items-center gap-1 pt-1 text-[11px] font-semibold text-indigo-600 hover:underline"
                      >
                        {m.suggestedAction}
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer Prompt Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendPrompt(question);
            }}
            className="flex items-center gap-2 border-t border-slate-200 p-3 dark:border-slate-800"
          >
            <Input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask LocalLoop AI..."
              className="h-9 flex-1 text-xs"
            />
            <Button
              type="submit"
              size="sm"
              disabled={asking || !question.trim()}
            >
              <Send className="h-3.5 w-3.5" />
            </Button>
          </form>
        </div>
      )}

      {/* Floating AI Trigger Pill */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="ll-cta-primary flex items-center gap-2 rounded-full px-4 py-3 text-sm font-semibold transition hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-yellow-400 cursor-pointer"
      >
        <Bot className="h-5 w-5" />
        <span>AI Help</span>
        <Badge
          variant="default"
          className="border-orange-300/60 bg-orange-500 text-[10px] text-white dark:border-purple-400/50 dark:bg-purple-600 dark:text-white"
        >
          Ask
        </Badge>
      </button>
    </div>
  );
}
