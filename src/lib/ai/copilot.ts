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
  crmWalkInCustomers?: number;
  businessGmvProcessed: number;
  platformMrr: number;
  openTicketsCount: number;
  openTicketSubjects: string[];
  activeSubscriptionsCount?: number;
  pendingSubscriptionsCount?: number;
  smsGatewayActive?: boolean;
  whatsappGatewayActive?: boolean;
  topBusinesses?: Array<{
    name: string;
    city: string | null;
    category: string;
    approvalStatus: string;
    salesCount: number;
    gmv: number;
    customersCount: number;
    staffCount: number;
  }>;
  recentCustomers?: Array<{
    name: string;
    phone: string;
    shopsCount: number;
    visits: number;
    spent: number;
  }>;
}

export function answerAdminCopilot(
  question: string,
  ctx: AdminCopilotContext
) {
  const q = question.toLowerCase();
  const topBiz = ctx.topBusinesses ?? [];
  const topCust = ctx.recentCustomers ?? [];

  if (
    /(explain|everything|guide|tour|how to|checklist|playbook|start|overview|dashboard|what can i do)/.test(
      q
    )
  ) {
    return {
      answer: `Welcome to the LocalLoop Super Admin Command Center! Here is your complete guide: You oversee ${ctx.totalBusinesses} business(es) (${ctx.approvedBusinesses} approved, ${ctx.pendingBusinesses.length} pending), ${ctx.totalCustomers} registered customer(s)${ctx.crmWalkInCustomers ? ` + ${ctx.crmWalkInCustomers} shop walk-in customer(s)` : ""}, ₹${ctx.businessGmvProcessed.toLocaleString("en-IN")} total vendor GMV, and ₹${ctx.platformMrr.toLocaleString("en-IN")}/mo platform MRR. Follow this daily workflow to manage everything:`,
      highlights: [
        `1. Approvals & Businesses (/admin): Inspect owner contact, staff, CRM customers & stock net worth, then Approve/Suspend shops.`,
        `2. Customer Monitoring (/admin/customers): Search any registered or walk-in customer, inspect bills/UPI payments & loyalty cards.`,
        `3. Subscriptions & Plans (/admin/subscriptions): Verify vendor UPI UTR payment proofs and activate Basic/Medium/Premium plans.`,
        `4. OTP & Messaging (/admin/otp-logs): Monitor live SMSGate (${ctx.smsGatewayActive ? "Active" : "Off"}) & WhatsApp Bridge (${ctx.whatsappGatewayActive ? "Active" : "Off"}) logs.`,
        `5. Analytics & Support (/admin/analytics, /admin/support): Track growth and resolve open tickets (${ctx.openTicketsCount} open).`,
      ],
      suggestedAction: "Open Platform Analytics",
      suggestedHref: "/admin/analytics",
    };
  }

  if (/(sms|whatsapp|otp|bridge|offline|pwa|sync|email|delivery)/.test(q)) {
    return {
      answer: `Messaging & Offline Status: SMS Gateway is ${ctx.smsGatewayActive ? "ACTIVE (SMSGate SIM)" : "NOT CONFIGURED"}, and WhatsApp Gateway is ${ctx.whatsappGatewayActive ? "ACTIVE" : "NOT CONFIGURED"}. Installed Android/Desktop apps also support Offline POS billing — queued bills auto-sync when internet reconnects.`,
      highlights: [
        `SMS OTP & Receipts: Powered by your connected Android SMSGate gateway.`,
        `WhatsApp OTP & Receipts: Dispatched automatically via your configured WhatsApp bridge/API.`,
        `Offline App Support: Visited dashboards & POS catalog stay cached; offline bills auto-sync once back online.`,
      ],
      suggestedAction: "Open OTP & Messaging Logs",
      suggestedHref: "/admin/otp-logs",
    };
  }

  if (/(customer|buyer|crm|spender|loyalty|wallet|visit)/.test(q)) {
    return {
      answer: `LocalLoop currently tracks ${ctx.totalCustomers} registered customer account(s)${ctx.crmWalkInCustomers ? ` and ${ctx.crmWalkInCustomers} shop walk-in CRM customer(s)` : ""}. You can inspect any customer's linked shops, loyalty points, bills, and payment methods inside Customer Monitoring.`,
      highlights:
        topCust.length > 0
          ? topCust.slice(0, 5).map(
              (c) =>
                `${c.name} (${c.phone}): ${c.shopsCount} shop(s), ${c.visits} visit(s), ₹${c.spent.toLocaleString("en-IN")} spent`
            )
          : ["No customer spend records yet — customers appear automatically on signup or first POS bill."],
      suggestedAction: "Open Customer Monitoring",
      suggestedHref: "/admin/customers",
    };
  }

  if (/(pending|approve|approval|business|salon|shop|vendor|top|staff|stock)/.test(q)) {
    return {
      answer: `There are ${ctx.totalBusinesses} registered businesses (${ctx.approvedBusinesses} approved, ${ctx.pendingBusinesses.length} pending approval). Click "Inspect" or "Full Details" on any business card to audit inventory valuation, staff sales, expenses, and net worth.`,
      highlights:
        ctx.pendingBusinesses.length > 0
          ? ctx.pendingBusinesses
              .slice(0, 4)
              .map((b) => `Pending Approval: ${b.name} (${b.city ?? "Local"})`)
          : topBiz.length > 0
            ? topBiz.slice(0, 4).map(
                (b) =>
                  `${b.name} (${b.category}, ${b.city ?? "Local"}): ${b.salesCount} bills · ₹${b.gmv.toLocaleString("en-IN")} GMV · ${b.staffCount} staff · ${b.customersCount} customers`
              )
            : ["All registered businesses have been reviewed."],
      suggestedAction: "Open Approvals & Businesses",
      suggestedHref: "/admin",
    };
  }

  if (/(mrr|gmv|revenue|subscription|money|billing|plan|utr|upi)/.test(q)) {
    return {
      answer: `Platform Subscription MRR is ₹${ctx.platformMrr.toLocaleString("en-IN")} (${ctx.activeSubscriptionsCount ?? 0} active paid, ${ctx.pendingSubscriptionsCount ?? 0} awaiting UTR review), while vendor shops have processed ₹${ctx.businessGmvProcessed.toLocaleString("en-IN")} in local customer sales GMV.`,
      highlights: [
        `Platform MRR: ₹${ctx.platformMrr.toLocaleString("en-IN")}`,
        `Vendor GMV Processed: ₹${ctx.businessGmvProcessed.toLocaleString("en-IN")}`,
        `Guide: Review UTR references in Subscriptions & Plans to activate Basic (1 biz/3 staff), Medium (3 biz/10 staff), or Premium (10 biz/30 staff).`,
      ],
      suggestedAction: "Open Subscriptions & Plans",
      suggestedHref: "/admin/subscriptions",
    };
  }

  if (/(ticket|support|issue|help|audit)/.test(q)) {
    return {
      answer: `There are currently ${ctx.openTicketsCount} open/in-review support ticket(s). Review audit logs and resolve shop owner escalations inside Support & Audit Logs.`,
      highlights:
        ctx.openTicketSubjects.length > 0
          ? ctx.openTicketSubjects.slice(0, 5)
          : ["No open support tickets."],
      suggestedAction: "Open Support & Audit Console",
      suggestedHref: "/admin/support",
    };
  }

  return {
    answer: `Super Admin Briefing: ${ctx.totalBusinesses} businesses (${ctx.pendingBusinesses.length} pending), ${ctx.totalCustomers} registered customer(s)${ctx.crmWalkInCustomers ? ` + ${ctx.crmWalkInCustomers} CRM walk-ins` : ""}, ₹${ctx.businessGmvProcessed.toLocaleString("en-IN")} vendor GMV, ₹${ctx.platformMrr.toLocaleString("en-IN")}/mo MRR, SMS ${ctx.smsGatewayActive ? "ON" : "OFF"}, WhatsApp ${ctx.whatsappGatewayActive ? "ON" : "OFF"}. Ask me to "Explain everything & guide me", inspect top businesses/customers, or check subscriptions!`,
    highlights: [
      `Pending business approvals: ${ctx.pendingBusinesses.length}`,
      `Pending subscription UTRs: ${ctx.pendingSubscriptionsCount ?? 0}`,
      `Open support tickets: ${ctx.openTicketsCount}`,
    ],
    suggestedAction: "Open AI Admin Guide",
    suggestedHref: "/admin/assistant",
  };
}
