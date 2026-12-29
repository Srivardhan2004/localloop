import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  Bot,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Mail,
  QrCode,
  ShieldCheck,
  Sparkles,
  Store,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { LandingAiBot } from "@/components/landing/landing-ai-bot";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";

export const instant = false;

const CATEGORIES = [
  {
    name: "Grocery, Kirana & Supermarkets",
    badge: "Retail",
    description:
      "Track purchase cost vs MRP, batch-wise expiry alerts (3/7/15/30 days), Excel/CSV bulk import, and FEFO stock rotation.",
    accent:
      "border-blue-200 bg-blue-50 text-blue-700 dark:border-purple-400/40 dark:bg-purple-500/20 dark:text-purple-200",
  },
  {
    name: "Tiles, Hardware & Clothing Stores",
    badge: "Variants",
    description:
      "Manage sizes, dimensions, colours, SKUs, supplier invoices, outstanding balances, and fast counter GST/UPI billing.",
    accent:
      "border-orange-200 bg-orange-50 text-orange-700 dark:border-yellow-400/40 dark:bg-yellow-500/15 dark:text-yellow-300",
  },
  {
    name: "Salons & Beauty Parlours",
    badge: "Services",
    description:
      "Schedule appointments, track staff-wise revenue & consumables, send birthday offers, and reward every 7th visit.",
    accent:
      "border-blue-200 bg-blue-50 text-blue-700 dark:border-purple-400/40 dark:bg-purple-500/20 dark:text-purple-200",
  },
  {
    name: "Car Wash & Detailing Centres",
    badge: "Loyalty",
    description:
      "Log vehicle numbers and wash types, assign technicians, run 10-wash free reward cards, and trigger service reminders.",
    accent:
      "border-orange-200 bg-orange-50 text-orange-700 dark:border-yellow-400/40 dark:bg-yellow-500/15 dark:text-yellow-300",
  },
  {
    name: "Gyms & Fitness Studios",
    badge: "Memberships",
    description:
      "Manage monthly, quarterly & annual plans, track daily attendance, automate renewal reminders, and boost referrals.",
    accent:
      "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
  {
    name: "Medical Stores & Pharmacies",
    badge: "Regulated",
    description:
      "Batch-level medicine stock, manufacturer records, low-stock alerts, and strict automatic blocking of expired items.",
    accent:
      "border-sky-200 bg-sky-50 text-sky-700 dark:border-purple-400/40 dark:bg-purple-500/20 dark:text-yellow-200",
  },
];

const MEMBERSHIP_TIERS = [
  {
    name: "Basic",
    subtitle: "For single local shops getting started",
    businesses: "1 Business",
    staff: "Up to 3 Staff Members",
    popular: false,
    highlights: [
      "Category-specific Owner & Staff dashboards",
      "Inventory, expiry alerts & Excel stock import",
      "Custom Merchant UPI QR & POS receipts",
      "Digital Customer Loyalty QR & coupons",
    ],
  },
  {
    name: "Medium",
    subtitle: "For growing shops & multi-branch owners",
    businesses: "Up to 3 Businesses",
    staff: "Up to 10 Staff Members",
    popular: true,
    highlights: [
      "Manage 3 outlets or business lines under one login",
      "Up to 10 permission-scoped staff counter logins",
      "Customer retention segments & SMS/WhatsApp offers",
      "AI Business Assistant for daily profit & reorder insights",
    ],
  },
  {
    name: "Premium",
    subtitle: "For multi-store networks & wholesale traders",
    businesses: "5 – 10 Businesses",
    staff: "20 – 30 Staff Members",
    popular: false,
    highlights: [
      "Unified analytics across 5–10 branches",
      "Large-team role controls & audit trail",
      "Full supplier invoice & net-profit tracking",
      "Priority onboarding & dedicated support",
    ],
  },
];

export default async function HomePage() {
  const user = await getCurrentUserContext();

  if (user) {
    redirect("/portal");
  }

  return (
    <div className="min-h-screen bg-[var(--ll-bg)] text-[var(--ll-text)] transition-colors duration-200">
      {/* Top Navigation — Centered Clean Pill + Theme Switcher */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-[var(--ll-header)] backdrop-blur-md transition-colors duration-200 dark:border-purple-500/25">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <div className="ll-logo-badge flex h-10 w-10 items-center justify-center rounded-xl font-bold">
              LL
            </div>
            <div>
              <span className="block text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                LOCAL<span className="text-blue-600 dark:text-yellow-400">LOOP</span>
              </span>
              <span className="block text-[11px] font-medium text-slate-500 dark:text-[#9e8ec2]">
                Local Business &amp; Loyalty OS
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 rounded-full border border-slate-200 bg-slate-50/90 px-6 py-2 text-xs font-semibold text-slate-700 shadow-sm dark:border-purple-500/30 dark:bg-[#100b1a]/90 dark:text-[#dfd2f2] lg:flex">
            <a href="#benefits" className="transition hover:text-blue-600 dark:hover:text-yellow-300">
              How It Helps
            </a>
            <a href="#categories" className="transition hover:text-blue-600 dark:hover:text-yellow-300">
              Businesses
            </a>
            <a href="#how-it-works" className="transition hover:text-blue-600 dark:hover:text-yellow-300">
              Sign-In Guide
            </a>
            <a href="#pricing" className="transition hover:text-blue-600 dark:hover:text-yellow-300">
              Plans
            </a>
            <a href="#support" className="transition hover:text-blue-600 dark:hover:text-yellow-300">
              Help
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeSwitcher />
            <Link
              href="/login"
              className="hidden rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 transition hover:border-blue-500 hover:text-blue-600 dark:border-purple-500/45 dark:bg-[#100b1a] dark:text-slate-100 dark:hover:border-yellow-400 dark:hover:text-yellow-300 sm:inline-flex"
            >
              Log In
            </Link>
            <Link
              href="/register"
              className="ll-cta-primary inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-bold transition"
            >
              Get started
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-slate-200 py-14 dark:border-purple-500/20 sm:py-20">
          {/* Ambient Glows */}
          <div className="pointer-events-none absolute -top-28 -left-24 h-96 w-96 rounded-full bg-blue-500/10 blur-3xl dark:bg-purple-600/20" />
          <div className="pointer-events-none absolute top-1/4 right-0 h-96 w-96 rounded-full bg-orange-400/10 blur-3xl dark:bg-yellow-400/10" />

          <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
            <div className="space-y-6 lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1.5 text-xs font-bold tracking-wide uppercase text-blue-700 dark:border-purple-500/40 dark:bg-purple-500/15 dark:text-yellow-300">
                <Sparkles className="h-3.5 w-3.5 text-orange-500 dark:text-yellow-400" />
                Built for Indian Shops, Salons, Car Washes, Gyms &amp; Traders
              </div>

              <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-5xl lg:leading-[1.1]">
                Run Your Shop Smarter.{" "}
                <span className="bg-gradient-to-r from-[#2563eb] via-[#1d4ed8] to-[#f97316] bg-clip-text text-transparent dark:from-[#facc15] dark:via-[#fde047] dark:to-[#a855f7]">
                  Keep Every Customer
                </span>{" "}
                Coming Back.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-slate-600 dark:text-[#d8ceeb] sm:text-lg">
                Stop losing money to forgotten expiry dates, manual stock registers, and one-time walk-ins.
                LocalLoop gives your business an owner profit dashboard, staff billing counter with your own{" "}
                <strong className="font-semibold text-slate-900 dark:text-yellow-300">UPI QR</strong>, and{" "}
                <strong className="font-semibold text-slate-900 dark:text-white">digital loyalty cards</strong>{" "}
                that turn walk-ins into lifelong regulars.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link
                  href="/register?type=business_owner"
                  className="ll-cta-primary inline-flex items-center gap-2 rounded-xl px-6 py-3.5 text-sm font-bold transition"
                >
                  <Store className="h-4 w-4" />
                  Create Business Account
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/login"
                  className="ll-cta-accent inline-flex items-center gap-2 rounded-xl px-6 py-3.5 text-sm font-bold transition"
                >
                  Sign In Now
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs font-medium text-slate-600 dark:text-[#c7b8e8]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-blue-600 dark:text-yellow-400" />
                  Direct-to-Owner UPI QR Payments
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-orange-500 dark:text-purple-400" />
                  Real Mobile SMS &amp; Email OTP
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  Phone, Tablet &amp; PC App (PWA)
                </span>
              </div>
            </div>

            {/* Hero Showcase Card */}
            <div className="relative lg:col-span-6">
              <div className="ll-card-surface relative overflow-hidden rounded-3xl border p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/hero-localloop.jpg"
                  alt="Local Indian business owner checking live stock analytics while a customer scans a LocalLoop loyalty and UPI payment QR"
                  className="aspect-video w-full rounded-2xl object-cover ring-1 ring-slate-200 dark:ring-purple-500/35"
                />
                <div className="mt-3 grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-center dark:border-purple-500/25 dark:bg-[#090611]">
                  <div>
                    <p className="text-xs font-medium text-slate-500 dark:text-[#9e8ec2]">
                      Stock &amp; Profit
                    </p>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      Live Margin Tracking
                    </p>
                  </div>
                  <div className="border-x border-slate-200 dark:border-purple-500/25">
                    <p className="text-xs font-medium text-slate-500 dark:text-[#9e8ec2]">
                      Checkout
                    </p>
                    <p className="text-sm font-bold text-blue-600 dark:text-yellow-400">
                      Your Own UPI QR
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500 dark:text-[#9e8ec2]">
                      Retention
                    </p>
                    <p className="text-sm font-bold text-orange-600 dark:text-purple-300">
                      QR Loyalty &amp; Coupons
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Quick Portal Role Selector Banner */}
        <section className="mx-auto -mt-6 max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="ll-card-surface grid gap-4 rounded-2xl border p-5 backdrop-blur-md sm:grid-cols-3">
            <Link
              href="/register?type=business_owner"
              className="group flex items-start gap-3.5 rounded-xl border border-transparent p-3 transition hover:border-blue-200 hover:bg-blue-50/70 dark:hover:border-yellow-400/40 dark:hover:bg-purple-500/15"
            >
              <div className="rounded-xl bg-blue-600 p-2.5 text-white shadow-sm dark:bg-yellow-400 dark:text-black">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-bold text-slate-900 group-hover:text-blue-600 dark:text-white dark:group-hover:text-yellow-300">
                  I Own a Business →
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-[#c7b8e8]">
                  Sign up to unlock your category dashboard, stock, expenses, staff control &amp; loyalty tools.
                </p>
              </div>
            </Link>

            <Link
              href="/login"
              className="group flex items-start gap-3.5 rounded-xl border border-transparent p-3 transition hover:border-orange-200 hover:bg-orange-50/70 dark:hover:border-purple-400/45 dark:hover:bg-purple-500/15"
            >
              <div className="rounded-xl bg-orange-500 p-2.5 text-white shadow-sm dark:bg-purple-600 dark:text-white">
                <UserCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-bold text-slate-900 group-hover:text-orange-600 dark:text-white dark:group-hover:text-purple-300">
                  I Am Business Staff →
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-[#c7b8e8]">
                  Sign in and select Staff Portal using your shop&apos;s Business ID to bill &amp; scan customer QRs.
                </p>
              </div>
            </Link>

            <Link
              href="/register?type=customer"
              className="group flex items-start gap-3.5 rounded-xl border border-transparent p-3 transition hover:border-emerald-200 hover:bg-emerald-50/70 dark:hover:border-emerald-400/40 dark:hover:bg-emerald-500/15"
            >
              <div className="rounded-xl bg-emerald-600 p-2.5 text-white shadow-sm dark:bg-emerald-500 dark:text-black">
                <QrCode className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-bold text-slate-900 group-hover:text-emerald-700 dark:text-white dark:group-hover:text-emerald-300">
                  I Am a Customer →
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-[#c7b8e8]">
                  One free account for all your local shop loyalty cards, QR rewards, coupons &amp; bills.
                </p>
              </div>
            </Link>
          </div>
        </section>

        {/* How LocalLoop Helps Your Local Business (Visual Feature Showcases) */}
        <section id="benefits" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-yellow-400">
              Why Local Owners Choose LocalLoop
            </span>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
              Two Problems Solved on One Easy Platform
            </h2>
            <p className="mt-3 text-base text-slate-600 dark:text-[#c7b8e8]">
              Designed for busy shopkeepers and service owners — zero complex accounting jargon, crystal-clear daily numbers.
            </p>
          </div>

          <div className="mt-14 space-y-16">
            {/* Showcase 1 */}
            <div className="grid items-center gap-10 lg:grid-cols-12">
              <div className="ll-card-surface overflow-hidden rounded-3xl border p-3 lg:col-span-6">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/inventory-growth.jpg"
                  alt="LocalLoop retail inventory value, profit growth analytics, and expiry alert dashboard illustration"
                  className="aspect-[4/3] w-full rounded-2xl object-cover"
                />
              </div>
              <div className="space-y-5 lg:col-span-6">
                <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 dark:border-purple-400/40 dark:bg-purple-500/20 dark:text-purple-200">
                  <BarChart3 className="h-3.5 w-3.5" />
                  Internal Business Management
                </div>
                <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white sm:text-3xl">
                  See Exactly Where Your Money &amp; Stock Go Every Day
                </h3>
                <p className="text-slate-600 dark:text-[#d8ceeb]">
                  Know your purchase cost vs MRP vs actual selling price, catch near-expiry stock before it spoils,
                  and track real net profit after rent, electricity, staff salaries, and supplier bills.
                </p>
                <ul className="grid gap-3 text-sm text-slate-700 dark:text-[#e8dcf7] sm:grid-cols-2">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-yellow-400" />
                    <span>Import entire Excel/CSV stock sheets in seconds</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-orange-500 dark:text-yellow-400" />
                    <span>3 / 7 / 15 / 30-day expiry alerts &amp; clearance offers</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-purple-400" />
                    <span>Auto-deduct stock on every staff or owner bill</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-orange-500 dark:text-purple-400" />
                    <span>Built-in AI Assistant answers profit &amp; reorder questions</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Showcase 2 */}
            <div className="grid items-center gap-10 lg:grid-cols-12">
              <div className="order-2 space-y-5 lg:order-1 lg:col-span-6">
                <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700 dark:border-yellow-400/40 dark:bg-yellow-500/15 dark:text-yellow-300">
                  <QrCode className="h-3.5 w-3.5" />
                  Customer Retention &amp; Billing
                </div>
                <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white sm:text-3xl">
                  Turn Walk-In Buyers Into Loyal Regulars With Your Own UPI QR
                </h3>
                <p className="text-slate-600 dark:text-[#d8ceeb]">
                  Upload your own shop UPI QR image or UPI ID in settings. At billing, your staff scans the customer&apos;s
                  loyalty QR or enters their phone number, applies coupons or rewards, and shows your QR — payments go
                  straight to your bank account.
                </p>
                <ul className="grid gap-3 text-sm text-slate-700 dark:text-[#e8dcf7] sm:grid-cols-2">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-orange-500 dark:text-yellow-400" />
                    <span>Upload your custom Merchant UPI QR for staff counters</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-purple-400" />
                    <span>Visit, spend &amp; points-based digital loyalty cards</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-orange-500 dark:text-yellow-400" />
                    <span>Automatic receipts sent straight to customer dashboard</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-purple-400" />
                    <span>Consent-based SMS, Email &amp; WhatsApp win-back offers</span>
                  </li>
                </ul>
              </div>
              <div className="ll-card-surface order-1 overflow-hidden rounded-3xl border p-3 lg:order-2 lg:col-span-6">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/pos-qr-feature.jpg"
                  alt="Smartphone showing digital customer loyalty rewards and UPI QR checkout at a local retail counter"
                  className="aspect-[4/3] w-full rounded-2xl object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Category-Specific Dashboards */}
        <section id="categories" className="border-y border-slate-200 bg-slate-50/80 py-16 dark:border-purple-500/20 dark:bg-[#090611]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="text-xs font-bold uppercase tracking-wider text-orange-600 dark:text-yellow-400">
                Category-Aware Workspaces
              </span>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Select Your Category — Get the Exact Tools You Need
              </h2>
              <p className="mt-3 text-sm text-slate-600 dark:text-[#c7b8e8] sm:text-base">
                A grocery store shouldn&apos;t see salon chairs, and a car wash shouldn&apos;t see medicine batches.
                LocalLoop adapts automatically when you register.
              </p>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {CATEGORIES.map((category) => (
                <div
                  key={category.name}
                  className="ll-card-surface flex flex-col justify-between rounded-2xl border p-6 transition hover:-translate-y-0.5 hover:border-blue-400 dark:hover:border-yellow-400/60"
                >
                  <div>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${category.accent}`}
                    >
                      {category.badge}
                    </span>
                    <h3 className="mt-3 text-lg font-bold text-slate-900 dark:text-white">
                      {category.name}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#c7b8e8]">
                      {category.description}
                    </p>
                  </div>
                  <Link
                    href="/register?type=business_owner"
                    className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-orange-600 dark:text-yellow-400 dark:hover:text-yellow-300"
                  >
                    Launch {category.badge} workspace
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Simple Sign-In & Sign-Up Flowchart Walkthrough */}
        <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-yellow-400">
              Guided Onboarding Flow
            </span>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              How Sign Up &amp; Sign In Work in 3 Clear Steps
            </h2>
            <p className="mt-3 text-sm text-slate-600 dark:text-[#c7b8e8] sm:text-base">
              Need instant guidance? Click the{" "}
              <strong className="font-semibold text-slate-900 dark:text-white">
                AI Sign-In &amp; Setup Help
              </strong>{" "}
              button at the bottom right of your screen anytime.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            <div className="ll-card-surface rounded-2xl border p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-sm font-bold text-white dark:bg-purple-600">
                1
              </div>
              <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
                Create Account or Sign In
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#c7b8e8]">
                New users tap <strong className="text-slate-900 dark:text-white">Get started</strong>, enter name, mobile &amp; email, verify the{" "}
                <strong className="text-slate-900 dark:text-white">6-digit OTP</strong>, and set a password. Existing users sign in anytime with email or 10-digit
                mobile (plus Forgot Password recovery).
              </p>
            </div>

            <div className="ll-card-surface rounded-2xl border p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500 text-sm font-bold text-white dark:bg-yellow-400 dark:text-black">
                2
              </div>
              <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
                Pick Business or Customer Portal
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#c7b8e8]">
                After signing in, choose <strong className="text-slate-900 dark:text-white">Customer Dashboard</strong> for loyalty cards &amp; receipts, or{" "}
                <strong className="text-slate-900 dark:text-white">Business Portal</strong> and select whether you are a{" "}
                <strong className="text-slate-900 dark:text-white">Business Owner</strong> or{" "}
                <strong className="text-slate-900 dark:text-white">Business Staff</strong>.
              </p>
            </div>

            <div className="ll-card-surface rounded-2xl border p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-sm font-bold text-white dark:bg-emerald-500 dark:text-black">
                3
              </div>
              <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
                Activate Membership or Staff ID
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#c7b8e8]">
                <strong className="text-slate-900 dark:text-white">Owners</strong> pick Basic, Medium, or Premium, scan Super Admin&apos;s UPI QR, submit the UTR,
                and unlock their dashboard within 24 hours. <strong className="text-slate-900 dark:text-white">Staff</strong> enter their Owner&apos;s Business ID
                and join once approved.
              </p>
            </div>
          </div>
        </section>

        {/* Membership Plans */}
        <section id="pricing" className="border-y border-slate-200 bg-slate-50/80 py-16 dark:border-purple-500/20 dark:bg-[#090611]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-yellow-400">
                Business Membership Plans
              </span>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Scale From 1 Shop to 10 Branches Seamlessly
              </h2>
              <p className="mt-3 text-sm text-slate-600 dark:text-[#c7b8e8] sm:text-base">
                Customer accounts are always free. Business owners choose a plan based on outlets and staff count,
                activate via UPI QR + UTR, and track their live membership countdown on the dashboard.
              </p>
            </div>

            <div className="mt-10 grid gap-6 lg:grid-cols-3">
              {MEMBERSHIP_TIERS.map((tier) => (
                <div
                  key={tier.name}
                  className={`ll-card-surface relative flex flex-col justify-between rounded-3xl border p-7 ${
                    tier.popular
                      ? "border-blue-500 ring-2 ring-blue-500/20 dark:border-yellow-400 dark:ring-yellow-400/30"
                      : ""
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
                        {tier.name}
                      </h3>
                      {tier.popular && (
                        <span className="ll-cta-accent rounded-full px-3 py-1 text-[11px] font-bold">
                          Recommended
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-[#9e8ec2]">
                      {tier.subtitle}
                    </p>

                    <div className="mt-5 space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-purple-500/25 dark:bg-[#090611]">
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                        <Store className="h-4 w-4 text-blue-600 dark:text-yellow-400" />
                        <span>{tier.businesses}</span>
                      </div>
                      <div className="flex items-center gap-2 text-sm font-bold text-emerald-700 dark:text-emerald-300">
                        <Users className="h-4 w-4" />
                        <span>{tier.staff}</span>
                      </div>
                    </div>

                    <ul className="mt-5 space-y-2.5 text-sm text-slate-700 dark:text-[#e4daf3]">
                      {tier.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-yellow-400" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href="/register?type=business_owner"
                    className={`mt-7 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition ${
                      tier.popular
                        ? "ll-cta-primary"
                        : "border border-slate-300 bg-white text-slate-800 hover:border-blue-500 hover:text-blue-600 dark:border-purple-500/45 dark:bg-[#161026] dark:text-purple-200 dark:hover:border-yellow-400 dark:hover:text-yellow-300"
                    }`}
                  >
                    <CreditCard className="h-4 w-4" />
                    Get Started with {tier.name}
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Help & Direct Support Section */}
        <section id="support" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="overflow-hidden rounded-3xl border border-blue-200 bg-gradient-to-br from-[#0f172a] via-[#1e3a8a] to-[#0f172a] p-8 text-white shadow-2xl dark:border-purple-500/40 dark:from-[#090611] dark:via-[#1a1033] dark:to-[#0d0718] sm:p-12">
            <div className="grid items-center gap-8 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-semibold text-orange-300 dark:text-yellow-300">
                  <ShieldCheck className="h-4 w-4" />
                  Personal Onboarding &amp; Vendor Support
                </div>
                <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                  Need Help Signing In, Setting Up Your Shop, or Activating Your Plan?
                </h2>
                <p className="text-sm leading-relaxed text-slate-200 dark:text-[#d8ceeb] sm:text-base">
                  Whether you need help importing your Excel stock list, connecting staff with a Business ID,
                  verifying an OTP, or confirming a membership payment — reach out directly or ask our built-in AI
                  Onboarding Guide in the bottom-right corner.
                </p>
                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <a
                    href="mailto:Srivardhandyavanapelli4@gmail.com?subject=LocalLoop%20Vendor%20Help%20Request"
                    className="ll-cta-accent inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition"
                  >
                    <Mail className="h-4 w-4" />
                    Email Support: Srivardhandyavanapelli4@gmail.com
                  </a>
                  <Link
                    href="/forgot-password"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
                  >
                    <Clock className="h-4 w-4" />
                    Reset Forgotten Password
                  </Link>
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-white/20 bg-white/10 p-6 backdrop-blur-sm dark:border-purple-500/35 dark:bg-black/40 lg:col-span-5">
                <div className="flex items-center gap-2.5">
                  <div className="rounded-xl bg-orange-500 p-2 text-white dark:bg-yellow-400 dark:text-black">
                    <Bot className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">AI Onboarding Bot Available 24/7</p>
                    <p className="text-xs text-slate-200 dark:text-[#c7b8e8]">
                      Tap the chat button in the bottom-right corner
                    </p>
                  </div>
                </div>
                <ul className="space-y-2 pt-2 text-xs text-slate-100 dark:text-[#e8dcf7]">
                  <li className="flex items-center gap-2">
                    <TrendingUp className="h-3.5 w-3.5 text-orange-300 dark:text-yellow-400" />
                    Ask: &ldquo;How do I sign up as a business owner?&rdquo;
                  </li>
                  <li className="flex items-center gap-2">
                    <TrendingUp className="h-3.5 w-3.5 text-orange-300 dark:text-yellow-400" />
                    Ask: &ldquo;How do staff sign in with a Business ID?&rdquo;
                  </li>
                  <li className="flex items-center gap-2">
                    <TrendingUp className="h-3.5 w-3.5 text-orange-300 dark:text-yellow-400" />
                    Ask: &ldquo;How does UPI QR loyalty work?&rdquo;
                  </li>
                  <li className="flex items-center gap-2">
                    <TrendingUp className="h-3.5 w-3.5 text-orange-300 dark:text-yellow-400" />
                    Ask: &ldquo;How do I contact support by email?&rdquo;
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-slate-50 py-8 text-xs text-slate-600 dark:border-purple-500/20 dark:bg-[#050508] dark:text-[#9e8ec2]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
            <span className="ll-logo-badge inline-flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-bold">
              LL
            </span>
            <span>LocalLoop — Local Business Management &amp; Customer Loyalty Platform</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/login" className="hover:text-blue-600 dark:hover:text-yellow-300">
              Sign in
            </Link>
            <Link href="/register" className="hover:text-blue-600 dark:hover:text-yellow-300">
              Sign up
            </Link>
            <Link href="/forgot-password" className="hover:text-blue-600 dark:hover:text-yellow-300">
              Forgot password
            </Link>
            <a
              href="mailto:Srivardhandyavanapelli4@gmail.com"
              className="font-semibold text-blue-600 hover:underline dark:text-yellow-400"
            >
              Srivardhandyavanapelli4@gmail.com
            </a>
          </div>
        </div>
      </footer>

      {/* Floating AI Sign-In & Sign-Up Onboarding Bot */}
      <LandingAiBot />
    </div>
  );
}
