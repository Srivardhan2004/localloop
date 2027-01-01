import type { EmployeePermissions } from "../auth/roles.ts";

export type CategoryDashboardKind =
  | "retail_grocery"
  | "retail_clothing"
  | "retail_general"
  | "salon"
  | "car_wash"
  | "gym"
  | "medical"
  | "food_local";

export interface CategoryModuleBlueprint {
  kind: CategoryDashboardKind;
  badgeLabel: string;
  headline: string;
  description: string;
  highlights: string[];
  upcomingPhases: Array<{
    title: string;
    phase: string;
    summary: string;
  }>;
  defaultNav: Array<{
    label: string;
    href: string;
    phaseNote?: string;
  }>;
}

const BLUEPRINTS: Record<CategoryDashboardKind, CategoryModuleBlueprint> = {
  retail_grocery: {
    kind: "retail_grocery",
    badgeLabel: "Retail & Expiry Workspace",
    headline: "Grocery & Kirana Inventory Operations",
    description:
      "Designed for batch-wise stock, purchase investment vs. selling value tracking, FEFO rotation, and expiry clearance alerts.",
    highlights: [
      "Purchase cost, MRP & actual selling price margin tracking",
      "Batch-wise expiry alerts (3 / 7 / 15 / 30 days) with expired sale blocking",
      "Supplier purchase invoices & damaged/returned stock tracking",
      "Phone-number & QR customer loyalty rewards",
    ],
    upcomingPhases: [
      {
        title: "Products, Batches & Expiry Alert Centre",
        phase: "Phase 3",
        summary: "Manual + CSV/Excel import, barcode lookup, and FEFO alerts.",
      },
      {
        title: "Suppliers, Invoices & Expenses",
        phase: "Phase 4",
        summary: "Supplier balances, rent/electricity/salary expense ledgers.",
      },
      {
        title: "POS Billing & Loyalty Wallet",
        phase: "Phase 5–7",
        summary: "Fast Cash/UPI/Card bills, receipts, and points rewards.",
      },
    ],
    defaultNav: [
      { label: "Overview", href: "/vendor" },
      { label: "Inventory & Batches", href: "/vendor/inventory" },
      { label: "Expiry Alert Centre", href: "/vendor/expiry" },
      { label: "Suppliers & Purchases", href: "/vendor/purchases" },
      { label: "POS Billing", href: "/vendor/pos" },
      { label: "Customer Bookings", href: "/vendor/services" },
      { label: "Expenses & Profit", href: "/vendor/expenses" },
      { label: "Customers CRM", href: "/vendor/customers" },
      { label: "Loyalty & Coupons", href: "/vendor/loyalty" },
      { label: "Campaigns & Offers", href: "/vendor/campaigns" },
      { label: "AI Assistant", href: "/vendor/assistant" },
      { label: "Subscription & Plan", href: "/vendor/billing" },
      { label: "Business & Branches", href: "/vendor/settings" },
      { label: "Staff & Permissions", href: "/vendor/employees" },
    ],
  },
  retail_clothing: {
    kind: "retail_clothing",
    badgeLabel: "Apparel & Variants Workspace",
    headline: "Clothing & Apparel Store Operations",
    description:
      "Tailored for size/colour variants, SKU-level stock, seasonal clearance coupons, and spend-based customer rewards.",
    highlights: [
      "Size, colour & style variant matrix per SKU",
      "Purchase investment vs. selling value & net margin tracking",
      "Clearance offers and threshold reward coupons",
      "Multi-branch stock visibility",
    ],
    upcomingPhases: [
      {
        title: "Variant Matrix & SKU Inventory",
        phase: "Phase 3",
        summary: "Track stock across sizes, colours, and product batches.",
      },
      {
        title: "Suppliers & Operating Expenses",
        phase: "Phase 4",
        summary: "Record wholesale invoices, rent, and staff salaries.",
      },
      {
        title: "Billing, Coupons & CRM",
        phase: "Phase 5–7",
        summary: "POS receipts, returns, and spend-based coupon rewards.",
      },
    ],
    defaultNav: [
      { label: "Overview", href: "/vendor" },
      { label: "Variants & Stock", href: "/vendor/inventory" },
      { label: "Suppliers & Purchases", href: "/vendor/purchases" },
      { label: "POS Billing", href: "/vendor/pos" },
      { label: "Customer Bookings", href: "/vendor/services" },
      { label: "Expenses & Profit", href: "/vendor/expenses" },
      { label: "Customers CRM", href: "/vendor/customers" },
      { label: "Loyalty & Coupons", href: "/vendor/loyalty" },
      { label: "Campaigns & Offers", href: "/vendor/campaigns" },
      { label: "AI Assistant", href: "/vendor/assistant" },
      { label: "Subscription & Plan", href: "/vendor/billing" },
      { label: "Business & Branches", href: "/vendor/settings" },
      { label: "Staff & Permissions", href: "/vendor/employees" },
    ],
  },
  retail_general: {
    kind: "retail_general",
    badgeLabel: "Retail Store Workspace",
    headline: "Electronics & General Retail Operations",
    description:
      "Unified SKU inventory, supplier purchase records, profit tracking, and customer loyalty.",
    highlights: [
      "SKU stock, purchase cost, MRP & selling price tracking",
      "Low-stock & out-of-stock alerts",
      "Operating expenses & net profit visibility",
      "Shared LocalLoop customer loyalty",
    ],
    upcomingPhases: [
      {
        title: "Product Catalog & Stock Ledger",
        phase: "Phase 3",
        summary: "SKU stock adjustments, damaged goods, and supplier links.",
      },
      {
        title: "POS Billing & Loyalty",
        phase: "Phase 5–7",
        summary: "Invoices, payment tracking, and repeat customer rewards.",
      },
    ],
    defaultNav: [
      { label: "Overview", href: "/vendor" },
      { label: "Inventory", href: "/vendor/inventory" },
      { label: "Suppliers & Purchases", href: "/vendor/purchases" },
      { label: "POS Billing", href: "/vendor/pos" },
      { label: "Customer Bookings", href: "/vendor/services" },
      { label: "Expenses & Profit", href: "/vendor/expenses" },
      { label: "Customers CRM", href: "/vendor/customers" },
      { label: "Loyalty & Coupons", href: "/vendor/loyalty" },
      { label: "Campaigns & Offers", href: "/vendor/campaigns" },
      { label: "AI Assistant", href: "/vendor/assistant" },
      { label: "Subscription & Plan", href: "/vendor/billing" },
      { label: "Business & Branches", href: "/vendor/settings" },
      { label: "Staff & Permissions", href: "/vendor/employees" },
    ],
  },
  salon: {
    kind: "salon",
    badgeLabel: "Salon & Parlour Workspace",
    headline: "Salon Appointments, Staff & Loyalty",
    description:
      "Built for appointment booking, haircut/facial/spa catalogues, stylist-wise revenue, consumables, and visit-based rewards.",
    highlights: [
      "Appointment scheduling & reminders",
      "Service catalogue (Haircut, Facial, Spa) & pricing",
      "Stylist/staff performance & service consumables cost",
      "Configurable visit rewards & birthday offers",
    ],
    upcomingPhases: [
      {
        title: "Service Billing & Customer CRM",
        phase: "Phase 5–6",
        summary: "Quick service bills, visit history, and inactive alerts.",
      },
      {
        title: "Appointments, Staff Revenue & Loyalty",
        phase: "Phase 7–8",
        summary: "Booking calendar, consumables tracking, and 7th-visit free rewards.",
      },
    ],
    defaultNav: [
      { label: "Overview", href: "/vendor" },
      { label: "Appointments & Services", href: "/vendor/services" },
      { label: "POS Billing", href: "/vendor/pos" },
      { label: "Expenses & Profit", href: "/vendor/expenses" },
      { label: "Customers CRM", href: "/vendor/customers" },
      { label: "Loyalty & Birthday Offers", href: "/vendor/loyalty" },
      { label: "Campaigns & Offers", href: "/vendor/campaigns" },
      { label: "AI Assistant", href: "/vendor/assistant" },
      { label: "Subscription & Plan", href: "/vendor/billing" },
      { label: "Business & Branches", href: "/vendor/settings" },
      { label: "Staff & Permissions", href: "/vendor/employees" },
    ],
  },
  car_wash: {
    kind: "car_wash",
    badgeLabel: "Car Wash Workspace",
    headline: "Vehicle Records, Wash History & Rewards",
    description:
      "Built for fast mobile + vehicle registration lookup, wash service selection, staff assignment, and configurable wash cards.",
    highlights: [
      "Customer mobile + vehicle registration, model & type",
      "Wash service selection, pricing & employee assignment",
      "Consumables & daily service expense tracking",
      "Configurable reward rules (e.g. 10 washes = 1 free basic wash)",
    ],
    upcomingPhases: [
      {
        title: "Service Billing & Customer Lookup",
        phase: "Phase 5–6",
        summary: "Fast phone lookup and Cash/UPI/Card wash receipts.",
      },
      {
        title: "Vehicle Registry & QR Wash Card",
        phase: "Phase 7–8",
        summary: "Vehicle wash logs and milestone wash reward verification.",
      },
    ],
    defaultNav: [
      { label: "Overview", href: "/vendor" },
      { label: "Vehicles & Wash Log", href: "/vendor/services" },
      { label: "POS Billing", href: "/vendor/pos" },
      { label: "Expenses & Profit", href: "/vendor/expenses" },
      { label: "Customers CRM", href: "/vendor/customers" },
      { label: "Rewards Card Rules", href: "/vendor/loyalty" },
      { label: "Campaigns & Offers", href: "/vendor/campaigns" },
      { label: "AI Assistant", href: "/vendor/assistant" },
      { label: "Subscription & Plan", href: "/vendor/billing" },
      { label: "Business & Branches", href: "/vendor/settings" },
      { label: "Staff & Permissions", href: "/vendor/employees" },
    ],
  },
  gym: {
    kind: "gym",
    badgeLabel: "Gym & Fitness Workspace",
    headline: "Memberships, Attendance & Renewals",
    description:
      "Built for monthly/quarterly/annual memberships, daily check-ins, trainer management, renewal alerts, and referral rewards.",
    highlights: [
      "Monthly, quarterly & annual membership plans",
      "Attendance check-ins & expiry renewal alerts",
      "Trainer assignments & payment history",
      "Referral bonus days for active members",
    ],
    upcomingPhases: [
      {
        title: "Member Payments & CRM",
        phase: "Phase 5–6",
        summary: "Membership billing, receipts, and retention tracking.",
      },
      {
        title: "Memberships, Attendance & Renewals",
        phase: "Phase 11",
        summary: "Full gym plans, check-in log, and trainer tools.",
      },
    ],
    defaultNav: [
      { label: "Overview", href: "/vendor" },
      { label: "POS Billing", href: "/vendor/pos" },
      { label: "Customer Bookings", href: "/vendor/services" },
      { label: "Expenses & Profit", href: "/vendor/expenses" },
      { label: "Customers CRM", href: "/vendor/customers" },
      { label: "Loyalty & Coupons", href: "/vendor/loyalty" },
      { label: "Campaigns & Offers", href: "/vendor/campaigns" },
      { label: "AI Assistant", href: "/vendor/assistant" },
      { label: "Subscription & Plan", href: "/vendor/billing" },
      { label: "Business & Branches", href: "/vendor/settings" },
      { label: "Trainers & Staff", href: "/vendor/employees" },
      { label: "Members & Attendance", href: "/vendor/gym" },
    ],
  },
  medical: {
    kind: "medical",
    badgeLabel: "Pharmacy & Compliance Workspace",
    headline: "Medical Store Inventory & Batch Safety",
    description:
      "Specialized for medicine batch numbers, expiry safeguards, supplier records, and applicable prescription sale controls.",
    highlights: [
      "Mandatory batch number, manufacturer & expiry tracking",
      "Hard blocking of expired or recalled medicines at billing",
      "Applicable prescription & Schedule H/H1 sale flags",
      "No patient clinical EHR storage in initial release",
    ],
    upcomingPhases: [
      {
        title: "Batch & Expiry Safeguard Engine",
        phase: "Phase 3–4",
        summary: "Batch-level stock tracking and supplier purchase records.",
      },
      {
        title: "Regulated Pharmacy Controls",
        phase: "Phase 11",
        summary: "Prescription requirement checks & Indian pharma safeguards.",
      },
    ],
    defaultNav: [
      { label: "Overview", href: "/vendor" },
      { label: "Medicines & Compliance", href: "/vendor/medical" },
      { label: "Batches & Inventory", href: "/vendor/inventory" },
      { label: "Expiry Alert Centre", href: "/vendor/expiry" },
      { label: "Suppliers & Purchases", href: "/vendor/purchases" },
      { label: "POS Billing", href: "/vendor/pos" },
      { label: "Customer Bookings", href: "/vendor/services" },
      { label: "Expenses & Profit", href: "/vendor/expenses" },
      { label: "Customers CRM", href: "/vendor/customers" },
      { label: "Loyalty & Coupons", href: "/vendor/loyalty" },
      { label: "Campaigns & Offers", href: "/vendor/campaigns" },
      { label: "AI Assistant", href: "/vendor/assistant" },
      { label: "Subscription & Plan", href: "/vendor/billing" },
      { label: "Business & Branches", href: "/vendor/settings" },
      { label: "Staff & Permissions", href: "/vendor/employees" },
    ],
  },
  food_local: {
    kind: "food_local",
    badgeLabel: "Local Food & Cafe Workspace",
    headline: "Cafe, Bakery & Local Service Operations",
    description:
      "Streamlined daily sales, operating expenses, and repeat customer loyalty cards without ERP clutter.",
    highlights: [
      "Quick billing & Cash/UPI/Card recording",
      "Daily expenses & net profit overview",
      "Digital QR loyalty & festival coupons",
    ],
    upcomingPhases: [
      {
        title: "Fast Billing & Daily Expenses",
        phase: "Phase 4–5",
        summary: "Record daily sales and ingredient/rent expenses.",
      },
      {
        title: "Customer Loyalty & Offers",
        phase: "Phase 6–7",
        summary: "Phone-number rewards and consent-based promotions.",
      },
    ],
    defaultNav: [
      { label: "Overview", href: "/vendor" },
      { label: "Stock & Ingredients", href: "/vendor/inventory" },
      { label: "Expiry Alert Centre", href: "/vendor/expiry" },
      { label: "POS Billing", href: "/vendor/pos" },
      { label: "Customer Bookings", href: "/vendor/services" },
      { label: "Expenses & Profit", href: "/vendor/expenses" },
      { label: "Customers CRM", href: "/vendor/customers" },
      { label: "Loyalty & Coupons", href: "/vendor/loyalty" },
      { label: "Campaigns & Offers", href: "/vendor/campaigns" },
      { label: "AI Assistant", href: "/vendor/assistant" },
      { label: "Subscription & Plan", href: "/vendor/billing" },
      { label: "Business & Branches", href: "/vendor/settings" },
      { label: "Staff & Permissions", href: "/vendor/employees" },
    ],
  },
};

export function resolveCategoryDashboardKind(
  categorySlug: string | null | undefined
): CategoryDashboardKind {
  switch (categorySlug) {
    case "grocery":
    case "supermarket":
      return "retail_grocery";
    case "clothing":
      return "retail_clothing";
    case "electronics":
      return "retail_general";
    case "salon":
      return "salon";
    case "car_wash":
      return "car_wash";
    case "gym":
      return "gym";
    case "medical":
      return "medical";
    default:
      return "food_local";
  }
}

export function getCategoryBlueprint(
  categorySlug: string | null | undefined
): CategoryModuleBlueprint {
  const kind = resolveCategoryDashboardKind(categorySlug);
  return BLUEPRINTS[kind];
}

export interface EmployeeTaskTile {
  key: keyof EmployeePermissions;
  title: string;
  description: string;
  phaseNote?: string;
  href?: string;
}

export function getPermittedEmployeeTiles(
  permissions: EmployeePermissions,
  categorySlug: string | null | undefined
): EmployeeTaskTile[] {
  const kind = resolveCategoryDashboardKind(categorySlug);
  const allTiles: EmployeeTaskTile[] = [
    {
      key: "can_bill",
      title:
        kind === "car_wash"
          ? "Create Wash Bill"
          : kind === "salon"
            ? "Service Checkout"
            : "POS Billing & Receipts",
      description: "Create customer bills and record Cash, UPI, or Card payments.",
      href: "/employee/pos",
    },
    {
      key: "can_scan_qr",
      title: "Scan Customer Loyalty QR",
      description: "Verify customer QR codes and credit visits or reward points.",
      href: "/employee/qr",
    },
    {
      key: "can_register_customers",
      title: "Register & Lookup Customers",
      description: "Find customers by verified mobile number and record consent.",
      href: "/employee/customers",
    },
    {
      key: "can_manage_appointments",
      title:
        kind === "car_wash"
          ? "Manage Wash Queue"
          : kind === "gym"
            ? "Gym Members & Check-In"
            : kind === "salon"
              ? "Appointments & Service Logs"
              : "Customer Bookings & Orders",
      description:
        kind === "gym"
          ? "Check in members and review renewal status."
          : "Manage customer appointment requests, order bookings, and ongoing service status.",
      href: kind === "gym" ? "/employee/gym" : "/employee/services",
    },
    {
      key: "can_manage_inventory",
      title: "Stock Adjustments & Expiry",
      description: "Update stock counts, record damaged items, and inspect batches.",
      href: "/employee/inventory",
    },
    {
      key: "can_view_reports",
      title: "Shift Revenue Summary",
      description: "View permitted daily transaction totals for your branch.",
      phaseNote: "Phase 5",
    },
    {
      key: "can_view_cost_price",
      title: "Purchase Cost Visibility",
      description: "View product purchase cost and margin details.",
      phaseNote: "Phase 3–4",
    },
  ];

  return allTiles.filter((tile) => Boolean(permissions[tile.key]));
}
