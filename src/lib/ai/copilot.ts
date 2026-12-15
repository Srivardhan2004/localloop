export interface ParsedProductInsert {
  name: string;
  purchaseCost: number;
  mrp: number;
  sellingPrice: number;
  qty: number;
  unit: string;
  expiryDate: string | null;
}

/**
 * Parses natural-language inventory commands such as:
 * "insert product Tata Salt 1kg cost 20 mrp 28 price 25 qty 30 expiry 2027-06-30"
 */
export function parseInventoryInsertCommand(
  input: string
):
  | { isInsertIntent: false }
  | { isInsertIntent: true; ok: true; product: ParsedProductInsert }
  | { isInsertIntent: true; ok: false; hint: string } {
  const trimmed = input.trim();
  const isInsert = /\b(insert|add|create)\b.*\b(product|products|item|items|stock|inventory)\b/i.test(
    trimmed
  );
  if (!isInsert) {
    return { isInsertIntent: false };
  }

  const extractNum = (pattern: RegExp): number | null => {
    const m = trimmed.match(pattern);
    if (!m || !m[1]) return null;
    const val = Number(m[1]);
    return Number.isFinite(val) ? val : null;
  };

  const cost = extractNum(/\b(?:purchase\s*cost|cost|cp)\s*[:=]?\s*₹?\s*(\d+(?:\.\d+)?)/i);
  const mrp = extractNum(/\b(?:mrp)\s*[:=]?\s*₹?\s*(\d+(?:\.\d+)?)/i);
  const selling = extractNum(
    /\b(?:selling\s*price|sell\s*price|price|sp)\s*[:=]?\s*₹?\s*(\d+(?:\.\d+)?)/i
  );
  const qty = extractNum(/\b(?:qty|quantity|stock|units?)\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
  const expiryMatch = trimmed.match(/\bexpiry\s*[:=]?\s*(\d{4}-\d{2}-\d{2})\b/i);
  const unitMatch = trimmed.match(/\bunit\s*[:=]?\s*([a-zA-Z]+)\b/i);

  // Extract product name: text after "product(s)/item" up to first numeric keyword or comma
  const nameMatch = trimmed.match(
    /\b(?:product|products|item|items)\s*[:=]?\s*["']?([A-Za-z0-9][A-Za-z0-9\s.&()-]{1,80}?)(?=\s*(?:,|purchase\s*cost\b|cost\b|cp\b|mrp\b|selling\s*price\b|sell\s*price\b|price\b|sp\b|qty\b|quantity\b|stock\b|expiry\b|unit\b|$))/i
  );

  const rawName = nameMatch?.[1]?.trim() ?? "";
  if (!rawName || rawName.length < 2) {
    return {
      isInsertIntent: true,
      ok: false,
      hint: 'Include product name, cost, MRP, selling price, and qty — e.g.: "insert product Tata Salt 1kg cost 20 mrp 28 price 25 qty 30"',
    };
  }

  const resolvedPrice = selling ?? mrp ?? cost;
  const resolvedMrp = mrp ?? resolvedPrice;
  const resolvedCost = cost ?? 0;

  if (resolvedPrice === null || qty === null) {
    return {
      isInsertIntent: true,
      ok: false,
      hint: `Got "${rawName}". Please also include price and qty (e.g., "insert product ${rawName} cost 20 mrp 28 price 25 qty 30") or use the Quick Add Product form below.`,
    };
  }

  return {
    isInsertIntent: true,
    ok: true,
    product: {
      name: rawName,
      purchaseCost: resolvedCost,
      mrp: resolvedMrp ?? resolvedPrice,
      sellingPrice: resolvedPrice,
      qty,
      unit: unitMatch?.[1] ?? "pcs",
      expiryDate: expiryMatch?.[1] ?? null,
    },
  };
}

export interface CustomerCopilotContext {
  customerName: string;
  phone: string | null;
  totalSpent: number;
  totalSavings: number;
  billsCount: number;
  cards: Array<{
    businessName: string;
    programName: string;
    programType: string;
    currentValue: number;
    targetValue: number;
    rewardTitle: string;
    cardCode: string;
    availableRewards: string[];
  }>;
  coupons: Array<{
    businessName: string;
    code: string;
    title: string;
    discountLabel: string;
    minOrderAmount: number;
  }>;
  unreadNotificationsCount: number;
  latestNotificationTitle: string | null;
}

export function answerCustomerCopilot(
  question: string,
  ctx: CustomerCopilotContext
) {
  const q = question.toLowerCase();

  if (/(reward|point|visit|qr|card|apply|redeem|use)/.test(q)) {
    const unlockedLines = ctx.cards.flatMap((c) =>
      c.availableRewards.map(
        (rw) =>
          `${c.businessName}: Unlocked "${rw}" — apply by showing QR card ${c.cardCode} at their billing counter.`
      )
    );

    const progressLines = ctx.cards.map(
      (c) =>
        `${c.businessName} (${c.programName}): ${c.currentValue} / ${c.targetValue} · Reward: ${c.rewardTitle} (Card: ${c.cardCode})`
    );

    const couponLines = ctx.coupons.map(
      (cp) =>
        `${cp.businessName}: Code ${cp.code} (${cp.discountLabel}, min order ₹${cp.minOrderAmount}) — tell staff or enter code at checkout.`
    );

    if (ctx.cards.length === 0 && ctx.coupons.length === 0) {
      return {
        answer: `Hi ${ctx.customerName}, you don't have any active loyalty cards or coupons linked to ${ctx.phone ?? "your account"} yet. Give your registered mobile number at any participating LocalLoop shop at checkout to start earning rewards!`,
        highlights: ["0 loyalty cards linked yet", "0 active coupons"],
        suggestedAction: "Open My Wallet & QR Cards",
        suggestedHref: "/customer",
      };
    }

    return {
      answer:
        unlockedLines.length > 0
          ? `You have ${unlockedLines.length} unlocked loyalty reward(s) ready to apply! Present your digital QR card at the shop's billing counter or QR scanner so staff can apply it to your bill.`
          : `Here is your loyalty progress and active coupons. Rewards apply at the participating shop's billing counter when you share your QR code or registered mobile number.`,
      highlights: [...unlockedLines, ...progressLines, ...couponLines].slice(0, 6),
      suggestedAction: "Open My Loyalty QR & Coupons",
      suggestedHref: "/customer",
    };
  }

  if (/(coupon|offer|discount|promo|code)/.test(q)) {
    if (ctx.coupons.length === 0) {
      return {
        answer: "No active coupons from your connected shops right now.",
        highlights: [`Unread inbox offers: ${ctx.unreadNotificationsCount}`],
        suggestedAction: "Check Offers Inbox",
        suggestedHref: "/customer",
      };
    }
    return {
      answer: `You have ${ctx.coupons.length} active coupon(s) available to redeem at checkout:`,
      highlights: ctx.coupons.map(
        (cp) =>
          `${cp.code} (${cp.businessName}): ${cp.discountLabel} · Min bill ₹${cp.minOrderAmount}`
      ),
      suggestedAction: "View My Coupons",
      suggestedHref: "/customer",
    };
  }

  if (/(spend|spent|saving|saved|bill|history|purchase)/.test(q)) {
    return {
      answer: `Across ${ctx.billsCount} recorded LocalLoop bill(s), your total spend is ₹${ctx.totalSpent.toLocaleString("en-IN")} and your total coupon/discount savings are ₹${ctx.totalSavings.toLocaleString("en-IN")}.`,
      highlights: [
        `Total Spend: ₹${ctx.totalSpent.toLocaleString("en-IN")}`,
        `Total Savings: ₹${ctx.totalSavings.toLocaleString("en-IN")}`,
        `Bills Linked: ${ctx.billsCount}`,
      ],
      suggestedAction: "View Purchase History",
      suggestedHref: "/customer",
    };
  }

  return {
    answer: `Hi ${ctx.customerName}! You are connected to ${ctx.cards.length} loyalty card(s), have ${ctx.coupons.length} coupon(s), and ${ctx.unreadNotificationsCount} unread notification(s). Ask me "What is my reward and where is it applied?" or "How much did I save?"`,
    highlights: [
      `Loyalty cards: ${ctx.cards.length}`,
      `Available coupons: ${ctx.coupons.length}`,
      ctx.latestNotificationTitle
        ? `Latest offer: ${ctx.latestNotificationTitle}`
        : "No unread notifications",
    ],
    suggestedAction: "Refresh My Wallet",
    suggestedHref: "/customer",
  };
}

export interface EmployeeCopilotContext {
  employeeName: string;
  businessName: string;
  permissions: {
    can_bill: boolean;
    can_scan_qr: boolean;
    can_register_customers: boolean;
    can_manage_appointments: boolean;
    can_manage_inventory: boolean;
    can_view_cost_price: boolean;
    can_view_reports: boolean;
  };
  lowStockNames: string[];
  expiringSoonNames: string[];
  recentBillsCount: number;
}

export function answerEmployeeCopilot(
  question: string,
  ctx: EmployeeCopilotContext
) {
  const q = question.toLowerCase();

  if (/(profit|margin|purchase cost|cost price|expense|salary|rent)/.test(q)) {
    if (!ctx.permissions.can_view_reports && !ctx.permissions.can_view_cost_price) {
      return {
        answer: `Profit, purchase costs, and expense reports at ${ctx.businessName} are restricted to the Business Owner or staff granted Reports permission.`,
        highlights: [
          "Allowed tasks: " +
            [
              ctx.permissions.can_bill && "POS Billing",
              ctx.permissions.can_scan_qr && "QR Loyalty Scan",
              ctx.permissions.can_register_customers && "Customer Lookup",
              ctx.permissions.can_manage_inventory && "Inventory Adjustments",
            ]
              .filter(Boolean)
              .join(", "),
        ],
        suggestedAction: "Go to Employee Workspace",
        suggestedHref: "/employee",
      };
    }
  }

  if (/(qr|loyalty|scan|reward|coupon)/.test(q)) {
    return {
      answer: ctx.permissions.can_scan_qr
        ? `To credit visits/points or apply a customer's reward at ${ctx.businessName}, open QR Scanner, enter or scan their card code (e.g., LL-KIRANA-ANITHA01), and verify it at checkout.`
        : "You do not currently have QR scanning permission enabled by your owner.",
      highlights: [
        "Customers earn rewards automatically on verified bills or QR check-ins.",
        "Expired or already-redeemed coupons are blocked automatically by the server.",
      ],
      suggestedAction: ctx.permissions.can_scan_qr ? "Open QR Scanner" : null,
      suggestedHref: ctx.permissions.can_scan_qr ? "/employee/qr" : null,
    };
  }

  if (/(bill|pos|checkout|payment|upi|cash|real)/.test(q)) {
    return {
      answer: `When creating a bill in Employee POS (/employee/pos), LocalLoop deducts batch stock in FEFO order, applies verified coupons, credits loyalty points, and records the Cash/UPI/Card payment in the shop's ledger. Note: actual money transfer happens via your shop's UPI QR or card machine — LocalLoop records the completed receipt.`,
      highlights: [
        `Recent shop bills logged: ${ctx.recentBillsCount}`,
        "Expired or recalled batches cannot be added to a bill.",
      ],
      suggestedAction: ctx.permissions.can_bill ? "Open Employee POS" : null,
      suggestedHref: ctx.permissions.can_bill ? "/employee/pos" : null,
    };
  }

  if (/(stock|low|expir|inventory|product)/.test(q)) {
    return {
      answer: `${ctx.businessName} currently has ${ctx.lowStockNames.length} low-stock item(s) and ${ctx.expiringSoonNames.length} item(s) expiring within 30 days.`,
      highlights: [
        ...ctx.lowStockNames.slice(0, 3).map((n) => `Low stock: ${n}`),
        ...ctx.expiringSoonNames.slice(0, 3).map((n) => `Expiring soon: ${n}`),
      ],
      suggestedAction: ctx.permissions.can_manage_inventory
        ? "Open Stock & Expiry"
        : null,
      suggestedHref: ctx.permissions.can_manage_inventory
        ? "/employee/inventory"
        : null,
    };
  }

  return {
    answer: `Hi ${ctx.employeeName}! You are active staff at ${ctx.businessName}. I can help you with POS billing steps, QR loyalty scans, customer registration, or low-stock/expiring items.`,
    highlights: [
      `Low-stock alerts: ${ctx.lowStockNames.length}`,
      `Expiring batches (30d): ${ctx.expiringSoonNames.length}`,
    ],
    suggestedAction: "Open Employee Dashboard",
    suggestedHref: "/employee",
  };
}

export interface AdminCopilotContext {
  totalBusinesses: number;
  approvedBusinesses: number;
  pendingBusinesses: Array<{ name: string; city: string | null }>;
  totalCustomers: number;
  businessGmvProcessed: number;
  platformMrr: number;
  openTicketsCount: number;
  openTicketSubjects: string[];
}

export function answerAdminCopilot(
  question: string,
  ctx: AdminCopilotContext
) {
  const q = question.toLowerCase();

  if (/(pending|approve|approval|business|salon|shop|vendor)/.test(q)) {
    return {
      answer: `There are ${ctx.totalBusinesses} total registered businesses (${ctx.approvedBusinesses} approved, ${ctx.pendingBusinesses.length} pending approval).`,
      highlights:
        ctx.pendingBusinesses.length > 0
          ? ctx.pendingBusinesses
              .slice(0, 5)
              .map((b) => `Pending: ${b.name} (${b.city ?? "Local"})`)
          : ["All registered businesses have been reviewed."],
      suggestedAction: "Open Approvals Queue",
      suggestedHref: "/admin",
    };
  }

  if (/(mrr|gmv|revenue|subscription|money|billing|plan)/.test(q)) {
    return {
      answer: `Platform Subscription MRR is ₹${ctx.platformMrr.toLocaleString("en-IN")} (Pilot Mode is active by default), while businesses have processed ₹${ctx.businessGmvProcessed.toLocaleString("en-IN")} in local vendor sales GMV through LocalLoop.`,
      highlights: [
        `Platform MRR: ₹${ctx.platformMrr.toLocaleString("en-IN")}`,
        `Vendor GMV Processed: ₹${ctx.businessGmvProcessed.toLocaleString("en-IN")}`,
        `Total Customers: ${ctx.totalCustomers}`,
      ],
      suggestedAction: "Open Platform Analytics",
      suggestedHref: "/admin/analytics",
    };
  }

  if (/(ticket|support|issue|help|audit)/.test(q)) {
    return {
      answer: `There are currently ${ctx.openTicketsCount} open/in-review support ticket(s).`,
      highlights:
        ctx.openTicketSubjects.length > 0
          ? ctx.openTicketSubjects.slice(0, 5)
          : ["No open support tickets."],
      suggestedAction: "Open Support & Audit Console",
      suggestedHref: "/admin/support",
    };
  }

  return {
    answer: `Platform Status: ${ctx.totalBusinesses} businesses (${ctx.pendingBusinesses.length} pending approval), ${ctx.totalCustomers} registered customers, ₹${ctx.businessGmvProcessed.toLocaleString("en-IN")} vendor GMV, ₹${ctx.platformMrr.toLocaleString("en-IN")} platform MRR, and ${ctx.openTicketsCount} open support ticket(s).`,
    highlights: [
      `Pending approvals: ${ctx.pendingBusinesses.length}`,
      `Open tickets: ${ctx.openTicketsCount}`,
    ],
    suggestedAction: "Open Super Admin Console",
    suggestedHref: "/admin",
  };
}
