"use client";

import * as React from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Moon, QrCode, ShieldCheck, Sun, Sunrise } from "lucide-react";

const DAWN_MILESTONES = [
  {
    time: "05:30 AM · PRE-DAWN NIGHT",
    title: "Shutters Down, Stock Still Audited",
    body: "While the market sleeps, LocalLoop quietly flags near-expiry items, pending supplier balances, and yesterday's net profit.",
    tag: "Zero Manual Registers",
    icon: Moon,
  },
  {
    time: "07:30 AM · GOLDEN DAWN",
    title: "Restock & Staff Shift Unlocked",
    body: "Morning wholesale stock goes in cleanly from Excel or quick search. Staff sign in with scoped permissions under your Business ID.",
    tag: "Role-Safe Counter Access",
    icon: Sunrise,
  },
  {
    time: "09:30 AM · BRIGHT BUSINESS DAY",
    title: "Fast Billing, UPI QR & Repeat Rewards",
    body: "Customers pay straight into your bank UPI QR and automatically receive SMS, WhatsApp, or Email receipts with loyalty rewards.",
    tag: "Walk-Ins Become Regulars",
    icon: Sun,
  },
];

export function GsapDawnShowcase() {
  const sectionRef = React.useRef<HTMLElement>(null);
  const skyLayerRef = React.useRef<HTMLDivElement>(null);
  const sunOrbRef = React.useRef<HTMLDivElement>(null);
  const horizonGlowRef = React.useRef<HTMLDivElement>(null);
  const cardsRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    gsap.registerPlugin(ScrollTrigger);

    const ctx = gsap.context(() => {
      // Smooth ScrollTrigger scrub: Night Indigo -> Dawn Amber -> Crisp Morning Sky
      if (skyLayerRef.current) {
        gsap.fromTo(
          skyLayerRef.current,
          {
            background:
              "linear-gradient(180deg, #070614 0%, #140d2b 58%, #28163a 100%)",
          },
          {
            background:
              "linear-gradient(180deg, #1d4ed8 0%, #60a5fa 52%, #fff7ed 100%)",
            ease: "none",
            scrollTrigger: {
              trigger: sectionRef.current,
              start: "top 80%",
              end: "bottom 45%",
              scrub: 0.9,
            },
          }
        );
      }

      if (sunOrbRef.current) {
        gsap.fromTo(
          sunOrbRef.current,
          { y: 120, scale: 0.72, opacity: 0.35 },
          {
            y: -48,
            scale: 1.15,
            opacity: 1,
            ease: "none",
            scrollTrigger: {
              trigger: sectionRef.current,
              start: "top 80%",
              end: "bottom 45%",
              scrub: 0.9,
            },
          }
        );
      }

      if (horizonGlowRef.current) {
        gsap.fromTo(
          horizonGlowRef.current,
          { opacity: 0.12, scaleX: 0.7 },
          {
            opacity: 0.85,
            scaleX: 1.15,
            ease: "none",
            scrollTrigger: {
              trigger: sectionRef.current,
              start: "top 80%",
              end: "bottom 50%",
              scrub: 0.9,
            },
          }
        );
      }

      const cards = cardsRef.current?.querySelectorAll(".ll-dawn-card");
      if (cards && cards.length > 0) {
        gsap.fromTo(
          cards,
          { y: 24, opacity: 0.35 },
          {
            y: 0,
            opacity: 1,
            stagger: 0.18,
            duration: 0.6,
            ease: "power2.out",
            scrollTrigger: {
              trigger: cardsRef.current,
              start: "top 82%",
              end: "center 55%",
              scrub: 0.7,
            },
          }
        );
      }
    }, sectionRef);

    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={sectionRef}
      className="relative overflow-hidden border-y border-slate-200 py-16 text-white dark:border-purple-500/25 sm:py-24"
    >
      {/* Scrubbed Night-to-Dawn Sky Backdrop */}
      <div
        ref={skyLayerRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, #070614 0%, #140d2b 58%, #28163a 100%)",
        }}
      />

      {/* Rising Dawn Horizon Glow + Sun Orb */}
      <div
        ref={horizonGlowRef}
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-1/2 h-48 w-[120%] -translate-x-1/2 rounded-full bg-orange-400/35 blur-3xl"
      />
      <div
        ref={sunOrbRef}
        aria-hidden="true"
        className="pointer-events-none absolute bottom-6 right-[10%] h-28 w-28 rounded-full bg-gradient-to-br from-yellow-300 via-orange-400 to-orange-500 opacity-60 blur-[1px] shadow-[0_0_80px_rgba(251,146,60,0.65)] sm:h-36 sm:w-36"
      />

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="ll-type-label inline-flex items-center gap-2 rounded-full border border-white/25 bg-black/25 px-3 py-1 text-yellow-300 backdrop-blur-sm">
            <ShieldCheck className="h-3.5 w-3.5" />
            Scroll To Watch Your Shop Go From Night Audit To Open Counter
          </span>
          <h2 className="ll-type-h2 mt-4 text-white drop-shadow-xs">
            Built For Every Hour Of An Indian Shopkeeper&apos;s Day
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-white/90 sm:text-base">
            From closing stock tally at night to your first morning UPI scan —
            LocalLoop stays calm, fast, and dependable online or offline.
          </p>
        </div>

        <div
          ref={cardsRef}
          className="mt-12 grid gap-4 sm:gap-6 md:grid-cols-3"
        >
          {DAWN_MILESTONES.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.title}
                className="ll-dawn-card ll-tactile flex flex-col justify-between rounded-2xl border border-white/20 bg-slate-950/75 p-6 backdrop-blur-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="ll-type-label text-yellow-300">
                      {step.time}
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-orange-300">
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <h3 className="mt-4 text-lg font-extrabold text-white">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-200">
                    {step.body}
                  </p>
                </div>

                <div className="mt-6 flex items-center gap-2 border-t border-white/15 pt-4 text-xs font-semibold text-blue-200">
                  <QrCode className="h-3.5 w-3.5 text-yellow-300" />
                  <span>{step.tag}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
