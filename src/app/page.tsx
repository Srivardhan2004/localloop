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

export const instant = false;

const CATEGORIES = [
  {
    name: "Grocery, Kirana & Supermarkets",
    badge: "Retail",
    description:
      "Track purchase cost vs MRP, batch-wise expiry alerts (3/7/15/30 days), Excel/CSV bulk import, and FEFO stock rotation.",
    accent: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
  },
  {
    name: "Tiles, Hardware & Clothing Stores",
    badge: "Variants",
    description:
      "Manage sizes, dimensions, colours, SKUs, supplier invoices, outstanding balances, and fast counter GST/UPI billing.",
    accent: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800",
  },
  {
    name: "Salons & Beauty Parlours",
    badge: "Services",
    description:
      "Schedule appointments, track staff-wise revenue & consumables, send birthday offers, and reward every 7th visit.",
    accent: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800",
  },
  {
    name: "Car Wash & Detailing Centres",
    badge: "Loyalty",
    description:
      "Log vehicle numbers and wash types, assign technicians, run 10-wash free reward cards, and trigger service reminders.",
    accent: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800",
  },
  {
    name: "Gyms & Fitness Studios",
    badge: "Memberships",
    description:
      "Manage monthly, quarterly & annual plans, track daily attendance, automate renewal reminders, and boost referrals.",
    accent: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
  },
  {
    name: "Medical Stores & Pharmacies",
    badge: "Regulated",
    description:
      "Batch-level medicine stock, manufacturer records, low-stock alerts, and strict automatic blocking of expired items.",
    accent: "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800",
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
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-emerald-600 font-bold text-white shadow-sm">
              LL
            </div>
            <div>
              <span className="block text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                LocalLoop
              </span>
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Local Business &amp; Loyalty OS
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex dark:text-slate-300">
            <a href="#benefits" className="transition hover:text-indigo-600 dark:hover:text-indigo-400">
              How It Helps
            </a>
            <a href="#categories" className="transition hover:text-indigo-600 dark:hover:text-indigo-400">
              Businesses
            </a>
            <a href="#how-it-works" className="transition hover:text-indigo-600 dark:hover:text-indigo-400">
              Sign-In Guide
            </a>
            <a href="#pricing" className="transition hover:text-indigo-600 dark:hover:text-indigo-400">
              Plans
            </a>
            <a href="#support" className="transition hover:text-indigo-600 dark:hover:text-indigo-400">
              Help
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500"
            >
              Get started
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-slate-200/80 bg-gradient-to-b from-indigo-50/70 via-white to-slate-50 py-14 sm:py-20 dark:border-slate-800 dark:from-indigo-950/30 dark:via-slate-950 dark:to-slate-950">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
            <div className="space-y-6 lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs font-semibold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                <Sparkles className="h-3.5 w-3.5" />
                Built for Indian Shops, Salons, Car Washes, Gyms &amp; Traders
              </div>

              <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:leading-[1.12] dark:text-white">
                Manage Inventory, Billing &amp;{" "}
                <span className="bg-gradient-to-r from-indigo-600 to-emerald-600 bg-clip-text text-transparent">
                  Repeat Customers
                </span>{" "}
                in One App.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
                Stop losing money to forgotten expiry dates, manual stock registers, and one-time walk-ins.
                LocalLoop gives your business an owner profit dashboard, staff billing counter with your own{" "}
                <strong className="font-semibold text-slate-800 dark:text-slate-100">UPI QR</strong>, and{" "}
                <strong className="font-semibold text-slate-800 dark:text-slate-100">digital loyalty cards</strong>{" "}
                that keep customers coming back.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/register?type=business_owner"
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-md shadow-indigo-600/20 transition hover:bg-indigo-500"
                >
                  <Store className="h-4 w-4" />
                  Create Business Account
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  Sign In (Owner / Staff / Customer)
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Direct-to-Owner UPI QR Payments
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Real Mobile SMS &amp; Email OTP
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Works on Phone, Tablet &amp; PC (PWA)
                </span>
              </div>
            </div>

            {/* Hero Illustration Card */}
            <div className="relative lg:col-span-6">
              <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-2.5 shadow-2xl shadow-indigo-950/10 dark:border-slate-800 dark:bg-slate-900">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/hero-localloop.jpg"
                  alt="Local Indian business owner checking live stock analytics while a customer scans a LocalLoop loyalty and UPI payment QR"
                  className="aspect-video w-full rounded-2xl object-cover"
                />
                <div className="mt-3 grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 p-3 text-center dark:bg-slate-800/70">
                  <div>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Stock &amp; Profit</p>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">Live Margin Tracking</p>
                  </div>
                  <div className="border-x border-slate-200 dark:border-slate-700">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Checkout</p>
                    <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">Your Own UPI QR</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Retention</p>
                    <p className="text-sm font-bold text-indigo-600 dark:text-indigo-400">QR Loyalty &amp; Coupons</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Quick Portal Role Selector Banner */}
        <section className="mx-auto -mt-6 max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-lg sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-900">
            <Link
              href="/register?type=business_owner"
              className="group flex items-start gap-3.5 rounded-xl p-3 transition hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40"
            >
              <div className="rounded-xl bg-indigo-100 p-2.5 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-bold text-slate-900 group-hover:text-indigo-700 dark:text-white dark:group-hover:text-indigo-300">
                  I Own a Business →
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  Sign up to unlock your category dashboard, stock, expenses, staff control &amp; loyalty tools.
                </p>
              </div>
            </Link>

            <Link
              href="/login"
              className="group flex items-start gap-3.5 rounded-xl p-3 transition hover:bg-amber-50/70 dark:hover:bg-amber-950/30"
            >
              <div className="rounded-xl bg-amber-100 p-2.5 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300">
                <UserCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-bold text-slate-900 group-hover:text-amber-700 dark:text-white dark:group-hover:text-amber-300">
                  I Am Business Staff →
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  Sign in and select Staff Portal using your shop&apos;s Business ID to bill &amp; scan customer QRs.
                </p>
              </div>
            </Link>

            <Link
              href="/register?type=customer"
              className="group flex items-start gap-3.5 rounded-xl p-3 transition hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30"
            >
              <div className="rounded-xl bg-emerald-100 p-2.5 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">
                <QrCode className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-bold text-slate-900 group-hover:text-emerald-700 dark:text-white dark:group-hover:text-emerald-300">
                  I Am a Customer →
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  One free account for all your local shop loyalty cards, QR rewards, coupons &amp; bills.
                </p>
              </div>
            </Link>
          </div>
        </section>

        {/* How LocalLoop Helps Your Local Business (Visual Feature Showcases) */}
        <section id="benefits" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Why Local Owners Choose LocalLoop
            </span>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
              Two Problems Solved on One Easy Platform
            </h2>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-300">
              Designed for busy shopkeepers and service owners — zero complex accounting jargon, crystal-clear daily numbers.
            </p>
          </div>

          <div className="mt-14 space-y-16">
            {/* Showcase 1: Inventory, Profit & Expiry */}
            <div className="grid items-center gap-10 lg:grid-cols-12">
              <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white p-3 shadow-xl lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/inventory-growth.jpg"
                  alt="LocalLoop retail inventory value, profit growth analytics, and expiry alert dashboard illustration"
                  className="aspect-[4/3] w-full rounded-2xl object-cover"
                />
              </div>
              <div className="space-y-5 lg:col-span-6">
                <div className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <BarChart3 className="h-3.5 w-3.5" />
                  Internal Business Management
                </div>
                <h3 className="text-2xl font-extrabold text-slate-900 sm:text-3xl dark:text-white">
                  See Exactly Where Your Money &amp; Stock Go Every Day
                </h3>
                <p className="text-slate-600 dark:text-slate-300">
                  Know your purchase cost vs MRP vs actual selling price, catch near-expiry stock before it spoils,
                  and track real net profit after rent, electricity, staff salaries, and supplier bills.
                </p>
                <ul className="grid gap-3 text-sm text-slate-700 sm:grid-cols-2 dark:text-slate-300">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>Import entire Excel/CSV stock sheets in seconds</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>3 / 7 / 15 / 30-day expiry alerts &amp; clearance offers</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>Auto-deduct stock on every staff or owner bill</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>Built-in AI Assistant answers profit &amp; reorder questions</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Showcase 2: Customer Loyalty & Direct UPI QR */}
            <div className="grid items-center gap-10 lg:grid-cols-12">
              <div className="order-2 space-y-5 lg:order-1 lg:col-span-6">
                <div className="inline-flex items-center gap-2 rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                  <QrCode className="h-3.5 w-3.5" />
                  Customer Retention &amp; Billing
                </div>
                <h3 className="text-2xl font-extrabold text-slate-900 sm:text-3xl dark:text-white">
                  Turn Walk-In Buyers Into Loyal Regulars With Your Own UPI QR
                </h3>
                <p className="text-slate-600 dark:text-slate-300">
                  Upload your own shop UPI QR image or UPI ID in settings. At billing, your staff scans the customer&apos;s
                  loyalty QR or enters their phone number, applies coupons or rewards, and shows your QR — payments go
                  straight to your bank account.
                </p>
                <ul className="grid gap-3 text-sm text-slate-700 sm:grid-cols-2 dark:text-slate-300">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                    <span>Upload your custom Merchant UPI QR for staff counters</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                    <span>Visit, spend &amp; points-based digital loyalty cards</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                    <span>Automatic receipts sent straight to customer dashboard</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                    <span>Consent-based SMS, Email &amp; WhatsApp win-back offers</span>
                  </li>
                </ul>
              </div>
              <div className="order-1 overflow-hidden rounded-3xl border border-slate-200 bg-white p-3 shadow-xl lg:order-2 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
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
        <section id="categories" className="border-y border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Category-Aware Workspaces
              </span>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Select Your Category — Get the Exact Tools You Need
              </h2>
              <p className="mt-3 text-sm text-slate-600 sm:text-base dark:text-slate-300">
                A grocery store shouldn&apos;t see salon chairs, and a car wash shouldn&apos;t see medicine batches.
                LocalLoop adapts automatically when you register.
              </p>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {CATEGORIES.map((category) => (
                <div
                  key={category.name}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-6 transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
                >
                  <div>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${category.accent}`}
                    >
                      {category.badge}
                    </span>
                    <h3 className="mt-3 text-lg font-bold text-slate-900 dark:text-white">{category.name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {category.description}
                    </p>
                  </div>
                  <Link
                    href="/register?type=business_owner"
                    className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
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
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Guided Onboarding Flow
            </span>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              How Sign Up &amp; Sign In Work in 3 Clear Steps
            </h2>
            <p className="mt-3 text-sm text-slate-600 sm:text-base dark:text-slate-300">
              Need instant guidance? Click the <strong className="font-semibold">AI Onboarding Guide</strong> button at the
              bottom right of your screen anytime.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white">
                1
              </div>
              <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
                Create Account or Sign In
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                New users tap <strong>Get started</strong>, enter name, mobile &amp; email, verify the{" "}
                <strong>6-digit OTP</strong>, and set a password. Existing users sign in anytime with email or 10-digit
                mobile (plus Forgot Password recovery).
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-sm font-bold text-white">
                2
              </div>
              <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
                Pick Business or Customer Portal
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                After signing in, choose <strong>Customer Dashboard</strong> for loyalty cards &amp; receipts, or{" "}
                <strong>Business Portal</strong> and select whether you are a <strong>Business Owner</strong> or{" "}
                <strong>Business Staff</strong>.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-600 text-sm font-bold text-white">
                3
              </div>
              <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
                Activate Membership or Staff ID
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                <strong>Owners</strong> pick Basic, Medium, or Premium, scan Super Admin&apos;s UPI QR, submit the UTR,
                and unlock their dashboard within 24 hours. <strong>Staff</strong> enter their Owner&apos;s Business ID
                and join once approved.
              </p>
            </div>
          </div>
        </section>

        {/* Membership Plans */}
        <section id="pricing" className="border-y border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Business Membership Plans
              </span>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Scale From 1 Shop to 10 Branches Seamlessly
              </h2>
              <p className="mt-3 text-sm text-slate-600 sm:text-base dark:text-slate-300">
                Customer accounts are always free. Business owners choose a plan based on outlets and staff count,
                activate via UPI QR + UTR, and track their live membership countdown on the dashboard.
              </p>
            </div>

            <div className="mt-10 grid gap-6 lg:grid-cols-3">
              {MEMBERSHIP_TIERS.map((tier) => (
                <div
                  key={tier.name}
                  className={`relative flex flex-col justify-between rounded-3xl border p-7 ${
                    tier.popular
                      ? "border-indigo-500 bg-indigo-50/40 shadow-xl ring-1 ring-indigo-500/30 dark:border-indigo-500 dark:bg-indigo-950/20"
                      : "border-slate-200 bg-slate-50/70 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">{tier.name}</h3>
                      {tier.popular && (
                        <span className="rounded-full bg-indigo-600 px-3 py-1 text-[11px] font-semibold text-white">
                          Recommended
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{tier.subtitle}</p>

                    <div className="mt-5 space-y-2 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                        <Store className="h-4 w-4 text-indigo-600" />
                        <span>{tier.businesses}</span>
                      </div>
                      <div className="flex items-center gap-2 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                        <Users className="h-4 w-4" />
                        <span>{tier.staff}</span>
                      </div>
                    </div>

                    <ul className="mt-5 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                      {tier.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href="/register?type=business_owner"
                    className={`mt-7 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition ${
                      tier.popular
                        ? "bg-indigo-600 text-white hover:bg-indigo-500"
                        : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-800"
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
          <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-8 text-white shadow-xl sm:p-12">
            <div className="grid items-center gap-8 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1 text-xs font-semibold text-indigo-200">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  Personal Onboarding &amp; Vendor Support
                </div>
                <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                  Need Help Signing In, Setting Up Your Shop, or Activating Your Plan?
                </h2>
                <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
                  Whether you need help importing your Excel stock list, connecting staff with a Business ID,
                  verifying an OTP, or confirming a membership payment — reach out directly or ask our built-in AI
                  Onboarding Guide in the bottom-right corner.
                </p>
                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <a
                    href="mailto:Srivardhandyavanpelli4@gmail.com?subject=LocalLoop%20Vendor%20Help%20Request"
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 shadow-md transition hover:bg-emerald-400"
                  >
                    <Mail className="h-4 w-4" />
                    Email Support: Srivardhandyavanpelli4@gmail.com
                  </a>
                  <Link
                    href="/forgot-password"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
                  >
                    <Clock className="h-4 w-4" />
                    Reset Forgotten Password
                  </Link>
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-white/15 bg-white/10 p-6 backdrop-blur-sm lg:col-span-5">
                <div className="flex items-center gap-2.5">
                  <div className="rounded-xl bg-indigo-500/30 p-2 text-indigo-200">
                    <Bot className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">AI Onboarding Bot Available 24/7</p>
                    <p className="text-xs text-slate-300">Tap the chat button in the bottom-right corner</p>
                  </div>
                </div>
                <ul className="space-y-2 pt-2 text-xs text-slate-200">
                  <li className="flex items-center gap-2">
                    <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                    Ask: &ldquo;How do I sign up as a business owner?&rdquo;
                  </li>
                  <li className="flex items-center gap-2">
                    <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                    Ask: &ldquo;How do staff sign in with a Business ID?&rdquo;
                  </li>
                  <li className="flex items-center gap-2">
                    <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                    Ask: &ldquo;How does UPI QR loyalty work?&rdquo;
                  </li>
                  <li className="flex items-center gap-2">
                    <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                    Ask: &ldquo;How do I contact support by email?&rdquo;
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-8 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-indigo-600 text-[10px] font-bold text-white">
              LL
            </span>
            <span>LocalLoop — Local Business Management &amp; Customer Loyalty Platform</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/login" className="hover:text-indigo-600 dark:hover:text-indigo-400">
              Sign in
            </Link>
            <Link href="/register" className="hover:text-indigo-600 dark:hover:text-indigo-400">
              Sign up
            </Link>
            <Link href="/forgot-password" className="hover:text-indigo-600 dark:hover:text-indigo-400">
              Forgot password
            </Link>
            <a
              href="mailto:Srivardhandyavanpelli4@gmail.com"
              className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Srivardhandyavanpelli4@gmail.com
            </a>
          </div>
        </div>
      </footer>

      {/* Floating AI Sign-In & Sign-Up Onboarding Bot */}
      <LandingAiBot />
    </div>
  );
}
