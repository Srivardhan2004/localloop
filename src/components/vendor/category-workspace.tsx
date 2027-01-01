import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  Car,
  CheckCircle2,
  Clock,
  Dumbbell,
  Package,
  Pill,
  Scissors,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { AnimatedCounter } from "@/components/ui/motion-primitives";
import type { UserBusinessSummary } from "@/lib/auth/rbac";
import type { MembershipCountdown } from "@/lib/billing/subscriptions";
import type { RetailInventoryMetrics } from "@/lib/inventory/metrics";
import type { SalesProfitSummary } from "@/lib/sales/billing";
import {
  type CategoryDashboardKind,
  getCategoryBlueprint,
} from "@/lib/business/categories";

function CategoryIcon({ kind }: { kind: CategoryDashboardKind }) {
  switch (kind) {
    case "retail_grocery":
      return <ShoppingBag className="h-5 w-5 text-indigo-600" />;
    case "retail_clothing":
      return <Shirt className="h-5 w-5 text-indigo-600" />;
    case "retail_general":
      return <Package className="h-5 w-5 text-indigo-600" />;
    case "salon":
      return <Scissors className="h-5 w-5 text-indigo-600" />;
    case "car_wash":
      return <Car className="h-5 w-5 text-indigo-600" />;
    case "gym":
      return <Dumbbell className="h-5 w-5 text-indigo-600" />;
    case "medical":
      return <Pill className="h-5 w-5 text-indigo-600" />;
    default:
      return <Building2 className="h-5 w-5 text-indigo-600" />;
  }
}

interface CategoryWorkspaceProps {
  business: UserBusinessSummary;
  membershipCountdown?: MembershipCountdown;
  branchCount: number;
  employeeCount: number;
  inventoryMetrics?: RetailInventoryMetrics | null;
  salesSummary?: SalesProfitSummary | null;
  customerStats?: { total: number; returning: number } | null;
  serviceStats?: {
    vehiclesCount: number;
    appointmentsToday: number;
    servicesCompleted: number;
  } | null;
  gymStats?: {
    activeMembers: number;
    expiringWithin7Days: number;
    todayCheckins: number;
  } | null;
}

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function CategoryWorkspace({
  business,
  membershipCountdown,
  branchCount,
  employeeCount,
  inventoryMetrics,
  salesSummary,
  customerStats,
  serviceStats,
  gymStats,
}: CategoryWorkspaceProps) {
  const blueprint = getCategoryBlueprint(business.category_slug);

  const hasAddress = Boolean(business.address?.trim());
  const hasHours = Object.keys(business.operating_hours ?? {}).length > 0;
  const hasStaff = employeeCount > 0;

  return (
    <div className="space-y-6">
      {/* Membership Countdown & 24-Hr Activation Banner */}
      {membershipCountdown && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-sm ${
            membershipCountdown.state === "active"
              ? "border-indigo-200 bg-indigo-50/70 text-indigo-950 dark:border-indigo-900 dark:bg-indigo-950/30 dark:text-indigo-100"
              : membershipCountdown.state === "pending_verification"
                ? "border-amber-200 bg-amber-50/80 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200"
                : "border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-200"
          }`}
        >
          <div className="flex items-start gap-2.5">
            <CalendarClock className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-400" />
            <div>
              <p className="font-semibold">
                Membership ({membershipCountdown.planName}):{" "}
                {membershipCountdown.label}
              </p>
              <p className="text-xs opacity-90">{membershipCountdown.detail}</p>
            </div>
          </div>
          <Link href="/vendor/billing">
            <Button size="sm" variant="outline">
              {membershipCountdown.state === "active"
                ? "Manage Plan"
                : "Pay / View Billing"}
            </Button>
          </Link>
        </div>
      )}

      {/* Approval & Pilot Status Banner */}
      {business.approval_status === "pending" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex items-start gap-2.5">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">
                Pending Super Admin Approval (Free Pilot Workspace Active)
              </p>
              <p className="text-xs opacity-90">
                You can configure your business profile, branches, and staff
                now. Network-wide customer discovery activates once approved.
              </p>
            </div>
          </div>
          <Badge variant="warning">Pending Approval</Badge>
        </div>
      )}

      {business.approval_status === "approved" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="font-semibold">
                Verified LocalLoop Business ({business.pilot_mode ? "Free Pilot" : "Subscribed"})
              </p>
              <p className="text-xs opacity-90">
                Your {business.category_name} dashboard is active and approved.
              </p>
            </div>
          </div>
          <Badge variant="success">Approved</Badge>
        </div>
      )}

      {(business.approval_status === "rejected" ||
        business.approval_status === "suspended") && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <p className="font-semibold">
                Account {business.approval_status}
              </p>
              <p className="text-xs opacity-90">
                {business.rejection_reason
                  ? `Reason: ${business.rejection_reason}`
                  : "Contact LocalLoop support or update your business details."}
              </p>
            </div>
          </div>
          <Badge variant="danger">{business.approval_status}</Badge>
        </div>
      )}

      {/* Live Sales Bar (All Categories) */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Today&apos;s Sales
            </p>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <p className="text-2xl font-bold">
              <AnimatedCounter
                value={salesSummary?.todaySales ?? 0}
                prefix="₹"
                decimals={0}
              />
            </p>
            <Link href="/vendor/pos">
              <Button size="sm">Open POS</Button>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Monthly Sales
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              <AnimatedCounter
                value={salesSummary?.monthlySales ?? 0}
                prefix="₹"
                decimals={0}
              />
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {salesSummary?.billCount ?? 0} total bills recorded
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase text-slate-500">
              Yearly Sales / Customers
            </p>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              <AnimatedCounter
                value={salesSummary?.yearlySales ?? 0}
                prefix="₹"
                decimals={0}
              />
            </p>
            <p className="mt-1 text-xs text-slate-500">
              <Link href="/vendor/customers" className="text-indigo-600 hover:underline">
                {customerStats?.total ?? 0} customers ({customerStats?.returning ?? 0} returning) →
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Category Header + Real Business Summary */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <CategoryIcon kind={blueprint.kind} />
                <div>
                  <Badge variant="info">{blueprint.badgeLabel}</Badge>
                  <h2 className="mt-1 text-lg font-semibold">
                    {blueprint.headline}
                  </h2>
                </div>
              </div>
              <Link href="/vendor/settings">
                <Button variant="outline" size="sm">
                  Configure Business
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {blueprint.description}
            </p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {blueprint.highlights.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700 dark:bg-slate-950 dark:text-slate-300"
                >
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        {/* Live Setup Checklist */}
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Onboarding Checklist</h2>
            <p className="text-xs text-slate-500">
              Complete your store setup before daily billing
            </p>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
              <span>Business address</span>
              <Badge variant={hasAddress ? "success" : "warning"}>
                {hasAddress ? "Added" : "Pending"}
              </Badge>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
              <span>Operating hours</span>
              <Badge variant={hasHours ? "success" : "warning"}>
                {hasHours ? "Set" : "Pending"}
              </Badge>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
              <span>Active branches</span>
              <Badge variant="info">{branchCount}</Badge>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
              <span>Staff accounts</span>
              <Badge variant={hasStaff ? "success" : "default"}>
                {employeeCount}
              </Badge>
            </div>
            <div className="flex gap-2 pt-2">
              <Link href="/vendor/settings" className="flex-1">
                <Button variant="outline" size="sm" className="w-full">
                  Edit Setup
                </Button>
              </Link>
              <Link href="/vendor/employees" className="flex-1">
                <Button size="sm" className="w-full">
                  <Users className="h-3.5 w-3.5" />
                  Add Staff
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Category-Specific Module Metrics */}
      {(blueprint.kind === "retail_grocery" ||
        blueprint.kind === "retail_clothing" ||
        blueprint.kind === "retail_general" ||
        blueprint.kind === "medical") && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Live Retail Investment & Expiry Overview
            </h3>
            <div className="flex flex-wrap gap-2">
              <Link href="/vendor/inventory">
                <Button size="sm">Manage Inventory</Button>
              </Link>
              <Link href="/vendor/purchases">
                <Button size="sm" variant="outline">
                  Purchases
                </Button>
              </Link>
              <Link href="/vendor/expenses">
                <Button size="sm" variant="outline">
                  Expenses
                </Button>
              </Link>
              <Link href="/vendor/expiry">
                <Button size="sm" variant="outline">
                  Expiry Alert Centre
                </Button>
              </Link>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader>
                <p className="text-xs font-medium uppercase text-slate-500">
                  Inventory Purchase Cost
                </p>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">
                  {formatInr(inventoryMetrics?.inventoryPurchaseCost ?? 0)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Total purchased investment across batches
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <p className="text-xs font-medium uppercase text-slate-500">
                  Current Stock Cost
                </p>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">
                  {formatInr(inventoryMetrics?.currentStockCost ?? 0)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Sellable inventory valued at purchase cost
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <p className="text-xs font-medium uppercase text-slate-500">
                  Stock at Selling Price
                </p>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">
                  {formatInr(inventoryMetrics?.stockAtSellingPrice ?? 0)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Potential Gross Margin:{" "}
                  {formatInr(inventoryMetrics?.potentialGrossMargin ?? 0)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <p className="text-xs font-medium uppercase text-slate-500">
                  {blueprint.kind === "retail_clothing"
                    ? "Active Products / Low Stock"
                    : "Expiry Alert Centre"}
                </p>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">
                  {blueprint.kind === "retail_clothing"
                    ? `${inventoryMetrics?.totalProducts ?? 0}`
                    : `${(inventoryMetrics?.expiringSoonBatches ?? 0) + (inventoryMetrics?.expiredBatches ?? 0)}`}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {blueprint.kind === "retail_clothing"
                    ? `${inventoryMetrics?.lowStockProducts ?? 0} low stock · ${inventoryMetrics?.outOfStockProducts ?? 0} out`
                    : `${inventoryMetrics?.expiringSoonBatches ?? 0} expiring soon · ${inventoryMetrics?.expiredBatches ?? 0} expired`}
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {blueprint.kind === "car_wash" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Live Car Wash Operations
            </h3>
            <div className="flex gap-2">
              <Link href="/vendor/services">
                <Button size="sm">Open Wash & Vehicle Desk</Button>
              </Link>
              <Link href="/vendor/loyalty">
                <Button size="sm" variant="outline">
                  Wash Rewards Card
                </Button>
              </Link>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader>
                <p className="text-xs font-medium uppercase text-slate-500">
                  Vehicles Registered
                </p>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">
                  {serviceStats?.vehiclesCount ?? 0}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {serviceStats?.servicesCompleted ?? 0} washes completed
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <p className="text-xs font-medium uppercase text-slate-500">
                  Configurable Wash Rewards
                </p>
              </CardHeader>
              <CardContent>
                <p className="text-sm font-semibold">
                  Loyalty {business.settings?.loyalty_enabled ? "Enabled" : "Paused"}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  <Link href="/vendor/loyalty" className="text-indigo-600 hover:underline">
                    Configure wash reward rules →
                  </Link>
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <p className="text-xs font-medium uppercase text-slate-500">
                  Active Wash Staff
                </p>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{employeeCount}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Track staff-wise wash revenue
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {blueprint.kind === "salon" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Live Salon & Parlour Operations
            </h3>
            <div className="flex gap-2">
              <Link href="/vendor/services">
                <Button size="sm">Open Appointments & Services</Button>
              </Link>
              <Link href="/vendor/loyalty">
                <Button size="sm" variant="outline">
                  Loyalty & Offers
                </Button>
              </Link>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader>
                <p className="text-xs font-medium uppercase text-slate-500">
                  Appointments Today
                </p>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">
                  {serviceStats?.appointmentsToday ?? 0}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {serviceStats?.servicesCompleted ?? 0} services completed
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <p className="text-xs font-medium uppercase text-slate-500">
                  Stylists & Staff
                </p>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{employeeCount}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Stylist revenue & consumables tracked
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <p className="text-xs font-medium uppercase text-slate-500">
                  Visit Rewards & Coupons
                </p>
              </CardHeader>
              <CardContent>
                <p className="text-sm font-semibold">
                  Loyalty {business.settings?.loyalty_enabled ? "Enabled" : "Paused"}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  <Link href="/vendor/loyalty" className="text-indigo-600 hover:underline">
                    Manage reward rules & birthday coupons →
                  </Link>
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {blueprint.kind === "gym" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Gym Memberships & Attendance
            </h2>
            <Link
              href="/vendor/gym"
              className="text-xs font-medium text-indigo-600 hover:underline"
            >
              Open Gym Console →
            </Link>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader>
                <p className="text-xs font-medium uppercase text-slate-500">
                  Active Members
                </p>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">
                  {gymStats?.activeMembers ?? 0}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {gymStats?.expiringWithin7Days ?? 0} renewals due within 7 days
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <p className="text-xs font-medium uppercase text-slate-500">
                  Trainers & Staff
                </p>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{employeeCount}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Manage trainers in Staff & Permissions
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <p className="text-xs font-medium uppercase text-slate-500">
                  Today&apos;s Check-Ins
                </p>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold text-emerald-600">
                  {gymStats?.todayCheckins ?? 0}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  <Link href="/vendor/gym" className="text-indigo-600 hover:underline">
                    Record check-ins & referral bonuses →
                  </Link>
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {blueprint.kind === "medical" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Live Medical Store &amp; Pharmacy Operations
            </h2>
            <div className="flex flex-wrap gap-2">
              <Link href="/vendor/medical">
                <Button size="sm">Open Medicines &amp; Compliance</Button>
              </Link>
              <Link href="/vendor/expiry">
                <Button size="sm" variant="outline">
                  Expiry Alert Centre
                </Button>
              </Link>
              <Link href="/vendor/services">
                <Button size="sm" variant="outline">
                  Customer Order Bookings
                </Button>
              </Link>
            </div>
          </div>
          <Card className="border-indigo-200 bg-indigo-50/40 dark:border-indigo-900 dark:bg-indigo-950/20">
            <CardContent className="flex items-start gap-3 pt-5 pb-5 text-sm">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
              <div>
                <p className="font-semibold">
                  Pharmaceutical Safety &amp; Compliance Mode Active
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Batch tracking, expired/recalled medicine blocking, and
                  prescription restriction flags are enforced across inventory
                  and billing. Patient medical histories are not stored.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Upcoming Category Modules Roadmap */}
      <Card id="upcoming">
        <CardHeader>
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-indigo-600" />
            <h2 className="font-semibold">
              Modules Configured for {business.category_name ?? "Your Business"}
            </h2>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-3">
          {blueprint.upcomingPhases.map((mod) => (
            <div
              key={mod.title}
              className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"
            >
              <Badge variant="default">{mod.phase}</Badge>
              <h3 className="mt-2 text-sm font-semibold">{mod.title}</h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {mod.summary}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
