"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Bot,
  Mail,
  MessageSquareText,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface BotMessage {
  id: string;
  sender: "bot" | "user";
  text: string;
  actionHref?: string;
  actionLabel?: string;
}

const QUICK_TOPICS = [
  "How do I sign up?",
  "How do I sign in?",
  "How do membership plans work?",
  "How do staff join with Business ID?",
  "Need help / Support email",
];

function answerVisitorQuestion(raw: string): {
  text: string;
  actionHref?: string;
  actionLabel?: string;
} {
  const q = raw.toLowerCase();

  if (/(sign up|signup|register|create account|new user|otp)/.test(q)) {
    return {
      text:
        "To Sign Up: Click 'Get started' (/register), enter your Full Name, 10-digit Mobile Number, Email, verify with a 6-digit Mobile SMS or Email OTP, and set a Password. After creating your account, you pick Business (Owner or Staff) or Customer!",
      actionHref: "/register",
      actionLabel: "Open Sign Up (/register)",
    };
  }

  if (/(sign in|signin|login|log in|forgot|password)/.test(q)) {
    return {
      text:
        "To Sign In: Go to /login and enter your registered Email or 10-digit Mobile Number + Password. Forgot your password? Click 'Forgot password?' (/forgot-password) to reset it using a 6-digit SMS or Email OTP.",
      actionHref: "/login",
      actionLabel: "Open Sign In (/login)",
    };
  }

  if (/(plan|membership|price|basic|medium|premium|pay|upi|24)/.test(q)) {
    return {
      text:
        "Membership Plans for Business Owners: Basic (1 business, 3 staff · ₹299/mo), Medium (3 businesses, 10 staff · ₹499/mo), Premium (5–10 businesses, 20–30 staff · ₹999/mo). Choose your plan in Business Portal, scan the Super Admin UPI QR, submit your UTR, and your dashboard activates within 24 hours after approval!",
      actionHref: "/register",
      actionLabel: "Get Started Now",
    };
  }

  if (/(staff|employee|business id|cashier|worker)/.test(q)) {
    return {
      text:
        "Staff Onboarding: Sign up/in -> choose Business -> Business Staff -> enter the Business ID shared by your shop owner, your 10-digit mobile number, and password. New staff wait once for the Business Owner's 1-click approval; previously approved staff open /employee directly!",
      actionHref: "/login",
      actionLabel: "Sign In for Staff Portal",
    };
  }

  if (/(help|support|email|contact|issue|problem|demo|human)/.test(q)) {
    return {
      text:
        "Need personal setup help or a shop onboarding demo? Email our LocalLoop support team anytime at Srivardhandyavanapelli4@gmail.com and we will assist you!",
      actionHref: "mailto:Srivardhandyavanapelli4@gmail.com",
      actionLabel: "Email Srivardhandyavanapelli4@gmail.com",
    };
  }

  return {
    text:
      "LocalLoop helps Grocery, Retail/Tiles, Salon, Car Wash, Gym & Medical shops manage stock & expiry alerts, accept direct Shop UPI QR payments with staff POS, and retain customers with digital loyalty QR cards & MSG91 SMS/WhatsApp offers. Need personal help? Email Srivardhandyavanapelli4@gmail.com.",
    actionHref: "/register",
    actionLabel: "Create Free Account",
  };
}

export function LandingAiBot() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<BotMessage[]>([
    {
      id: "welcome",
      sender: "bot",
      text:
        "Hi! I'm your LocalLoop Onboarding AI Assistant. Ask me how to Sign Up, Sign In, choose a Business Plan, connect Staff, or get our support email!",
    },
  ]);

  function askQuestion(question: string) {
    const trimmed = question.trim();
    if (!trimmed) return;
    const reply = answerVisitorQuestion(trimmed);
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: "user", text: trimmed },
      {
        id: `b-${Date.now() + 1}`,
        sender: "bot",
        text: reply.text,
        actionHref: reply.actionHref,
        actionLabel: reply.actionLabel,
      },
    ]);
    setInput("");
  }

  return (
    <div className="fixed right-5 bottom-5 z-50">
      {open && (
        <div className="mb-3 flex w-[340px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-2xl shadow-slate-900/15 dark:border-purple-500/40 dark:bg-[#100b1a] dark:shadow-black/70">
          <div className="ll-cta-primary flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2">
              <Bot className="h-5 w-5" />
              <div>
                <p className="text-sm font-bold leading-tight">
                  LocalLoop Help AI
                </p>
                <p className="text-[11px] opacity-85">
                  Sign in · Sign up · Vendor guide
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1 hover:bg-black/15 cursor-pointer"
              aria-label="Close AI Help Assistant"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="max-h-72 space-y-2.5 overflow-y-auto p-3 text-xs">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-xl p-2.5 leading-relaxed ${
                  m.sender === "user"
                    ? "ml-8 bg-blue-600 text-white dark:bg-purple-600 dark:text-white"
                    : "mr-4 border border-slate-200 bg-slate-50 text-slate-800 dark:border-purple-500/25 dark:bg-[#161026] dark:text-[#ece3fa]"
                }`}
              >
                <p>{m.text}</p>
                {m.actionHref && m.actionLabel && (
                  <div className="mt-2">
                    {m.actionHref.startsWith("mailto:") ? (
                      <a
                        href={m.actionHref}
                        className="ll-cta-accent inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold"
                      >
                        <Mail className="h-3 w-3" />
                        {m.actionLabel}
                      </a>
                    ) : (
                      <Link
                        href={m.actionHref}
                        className="ll-cta-primary inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold"
                      >
                        {m.actionLabel}
                      </Link>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5 border-t border-slate-200 bg-slate-50 px-3 py-2 dark:border-purple-500/25 dark:bg-[#090611]">
            {QUICK_TOPICS.map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => askQuestion(topic)}
                className="rounded-full border border-blue-200 bg-white px-2 py-0.5 text-[11px] font-medium text-blue-700 hover:border-orange-400 hover:bg-orange-50 hover:text-orange-700 dark:border-purple-500/40 dark:bg-[#161026] dark:text-yellow-300 dark:hover:bg-purple-500/25 cursor-pointer"
              >
                {topic}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              askQuestion(input);
            }}
            className="flex items-center gap-1.5 border-t border-slate-200 p-2.5 dark:border-purple-500/25"
          >
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask how to sign up or pay..."
              className="h-8 text-xs"
            />
            <Button type="submit" size="sm" className="h-8 px-2.5">
              <Send className="h-3.5 w-3.5" />
            </Button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="ll-cta-primary flex items-center gap-2 rounded-full px-4 py-3 text-sm font-semibold transition-transform hover:scale-105 cursor-pointer"
      >
        <Sparkles className="h-4 w-4 text-orange-300 dark:text-black" />
        <span>{open ? "Hide Help AI" : "AI Sign-In & Setup Help"}</span>
        <MessageSquareText className="h-4 w-4" />
      </button>
    </div>
  );
}
