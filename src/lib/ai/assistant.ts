export type AssistantIntent =
  | "expiring_products"
  | "inactive_customers"
  | "profit_and_top_products"
  | "slow_moving_and_reorder"
  | "spend_and_expenses"
  | "services_and_staff"
  | "offers_and_loyalty"
  | "business_overview";

export interface GroundedBusinessContext {
  businessName: string;
  categorySlug: string | null;
  expiringSoonItems: Array<{
    productName: string;
    expiryDate: string;
    qtyAvailable: number;
    daysLeft: number;
  }>;
  expiredBatchCount: number;
  lowStockItems: Array<{
    productName: string;
    qtyAvailable: number;
    threshold: number;
  }>;
  slowMovingItems: Array<{
    productName: string;
    qtyAvailable: number;
  }>;
  totalCustomers: number;
  returningCustomers: number;
  inactiveCustomersTotal: number;
  inactiveCustomersOptedIn: number;
  monthlySalesRevenue: number;
  monthlyCogs: number;
  monthlyGrossProfit: number;
  monthlyExpensesTotal: number;
  monthlyNetProfitEstimate: number;
  monthlyPurchasesInvestment: number;
  topExpensesByCategory: Array<{ category: string; amount: number }>;
  topProductsByRevenue: Array<{ name: string; revenue: number; qty: number }>;
  topServicesByRevenue: Array<{ name: string; revenue: number; count: number }>;
  topCouponsByUsage: Array<{ code: string; title: string; usedCount: number }>;
}

export interface AssistantReply {
  intent: AssistantIntent;
  answer: string;
  highlights: string[];
  suggestedAction: string | null;
  suggestedHref: string | null;
  factsUsed: Record<string, unknown>;
}

export const QUICK_ASSISTANT_PROMPTS = [
  "Which products are about to expire?",
  "Which customers haven't visited my shop in 30 days?",
  "What is my estimated gross profit this month?",
  "How much did I invest in inventory & expenses this month?",
  "Which products are not selling or need reorder?",
  "Which services generate the most revenue?",
  "Which offers performed best?",
];

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function detectAssistantIntent(question: string): AssistantIntent {
  const q = question.toLowerCase();

  if (/(expir|spoil|clearance|batch|shelf life)/.test(q)) {
    return "expiring_products";
  }
  if (/(inactive|haven't visited|not visited|30 days|returning|regular customer|churn)/.test(q)) {
    return "inactive_customers";
  }
  if (/(not selling|slow|reorder|out of stock|low stock|restock)/.test(q)) {
    return "slow_moving_and_reorder";
  }
  if (/(spend|spent|invest|purchase|expense|rent|electricity|salary|cost)/.test(q)) {
    return "spend_and_expenses";
  }
  if (/(profit|margin|most revenue|top product|best selling|gross|net)/.test(q)) {
    if (/(service|wash|salon|haircut|stylist|staff)/.test(q)) {
      return "services_and_staff";
    }
    return "profit_and_top_products";
  }
  if (/(service|wash|salon|haircut|stylist|staff)/.test(q)) {
    return "services_and_staff";
  }
  if (/(offer|coupon|campaign|loyalty|reward)/.test(q)) {
    return "offers_and_loyalty";
  }
  return "business_overview";
}

export function answerBusinessQuestionDeterministic(
  question: string,
  ctx: GroundedBusinessContext
): AssistantReply {
  const intent = detectAssistantIntent(question);

  switch (intent) {
    case "expiring_products": {
      if (ctx.expiringSoonItems.length === 0 && ctx.expiredBatchCount === 0) {
        return {
          intent,
          answer: `Good news: ${ctx.businessName} has no recorded batches expiring within the next 30 days and no expired batches currently on file. (If you haven't added batch expiry dates yet, add them in Inventory & Batches.)`,
          highlights: ["0 batches expiring within 30 days", "0 expired batches"],
          suggestedAction: "Open Expiry Alert Centre",
          suggestedHref: "/vendor/expiry",
          factsUsed: { expiringSoonCount: 0, expiredBatchCount: 0 },
        };
      }

      const topList = ctx.expiringSoonItems
        .slice(0, 5)
        .map(
          (i) =>
            `${i.productName}: ${i.qtyAvailable} unit(s) expiring in ${i.daysLeft} day(s) (${i.expiryDate})`
        );

      return {
        intent,
        answer: `You have ${ctx.expiringSoonItems.length} batch(es) expiring within 30 days and ${ctx.expiredBatchCount} already-expired batch(es) blocked from sale at ${ctx.businessName}.`,
        highlights:
          topList.length > 0
            ? topList
            : [`${ctx.expiredBatchCount} expired batch(es) require write-off.`],
        suggestedAction:
          "Review Expiry Alert Centre for clearance discounts (expired items remain blocked)",
        suggestedHref: "/vendor/expiry",
        factsUsed: {
          expiringSoonItems: ctx.expiringSoonItems.slice(0, 10),
          expiredBatchCount: ctx.expiredBatchCount,
        },
      };
    }

    case "inactive_customers": {
      if (ctx.totalCustomers === 0) {
        return {
          intent,
          answer: `${ctx.businessName} does not have any recorded CRM customers yet. Record customer mobile numbers during POS billing or in Customers CRM to track retention.`,
          highlights: ["0 CRM customers recorded"],
          suggestedAction: "Open Customers CRM",
          suggestedHref: "/vendor/customers",
          factsUsed: { totalCustomers: 0 },
        };
      }

      return {
        intent,
        answer: `${ctx.inactiveCustomersTotal} customer(s) haven't visited ${ctx.businessName} in the last 30 days (out of ${ctx.totalCustomers} total CRM customers). ${ctx.inactiveCustomersOptedIn} of those inactive customers have opted in to promotional offers.`,
        highlights: [
          `Total customers: ${ctx.totalCustomers}`,
          `Returning (active < 30d): ${ctx.returningCustomers}`,
          `Inactive (30d+): ${ctx.inactiveCustomersTotal} (${ctx.inactiveCustomersOptedIn} opted in)`,
        ],
        suggestedAction:
          ctx.inactiveCustomersOptedIn > 0
            ? "Create a consent-based re-engagement offer in Campaigns"
            : "Ask returning customers for marketing consent in Customers CRM",
        suggestedHref:
          ctx.inactiveCustomersOptedIn > 0
            ? "/vendor/campaigns"
            : "/vendor/customers",
        factsUsed: {
          totalCustomers: ctx.totalCustomers,
          returningCustomers: ctx.returningCustomers,
          inactiveCustomersTotal: ctx.inactiveCustomersTotal,
          inactiveCustomersOptedIn: ctx.inactiveCustomersOptedIn,
        },
      };
    }

    case "spend_and_expenses": {
      const totalOutflow =
        ctx.monthlyPurchasesInvestment + ctx.monthlyExpensesTotal;

      if (totalOutflow === 0) {
        return {
          intent,
          answer: `There are no supplier purchases or operating expenses recorded this month for ${ctx.businessName} yet.`,
          highlights: [
            "Monthly purchase investment: ₹0",
            "Monthly operating expenses: ₹0",
          ],
          suggestedAction: "Record Purchases or Operating Expenses",
          suggestedHref: "/vendor/expenses",
          factsUsed: {
            monthlyPurchasesInvestment: 0,
            monthlyExpensesTotal: 0,
          },
        };
      }

      const expHighlights = ctx.topExpensesByCategory
        .slice(0, 4)
        .map((e) => `${e.category}: ${formatInr(e.amount)}`);

      return {
        intent,
        answer: `This month at ${ctx.businessName}, you recorded ${formatInr(ctx.monthlyPurchasesInvestment)} in inventory purchases and ${formatInr(ctx.monthlyExpensesTotal)} in operating expenses (total recorded spending: ${formatInr(totalOutflow)}).`,
        highlights: [
          `Inventory purchases: ${formatInr(ctx.monthlyPurchasesInvestment)}`,
          `Operating expenses: ${formatInr(ctx.monthlyExpensesTotal)}`,
          ...expHighlights,
        ],
        suggestedAction: "Inspect full Expenses & Profit ledger",
        suggestedHref: "/vendor/expenses",
        factsUsed: {
          monthlyPurchasesInvestment: ctx.monthlyPurchasesInvestment,
          monthlyExpensesTotal: ctx.monthlyExpensesTotal,
          topExpensesByCategory: ctx.topExpensesByCategory,
        },
      };
    }

    case "profit_and_top_products": {
      if (ctx.monthlySalesRevenue === 0) {
        return {
          intent,
          answer: `No sales bills have been recorded this month for ${ctx.businessName} yet, so gross and net profit cannot be calculated from sales records yet.`,
          highlights: [
            "Monthly sales revenue: ₹0",
            `Monthly operating expenses recorded: ${formatInr(ctx.monthlyExpensesTotal)}`,
          ],
          suggestedAction: "Record a sale in POS Billing",
          suggestedHref: "/vendor/pos",
          factsUsed: {
            monthlySalesRevenue: 0,
            monthlyExpensesTotal: ctx.monthlyExpensesTotal,
          },
        };
      }

      const topProdHighlights = ctx.topProductsByRevenue
        .slice(0, 4)
        .map(
          (p) => `${p.name}: ${formatInr(p.revenue)} (${p.qty} unit(s) sold)`
        );

      return {
        intent,
        answer: `This month's recorded sales at ${ctx.businessName} total ${formatInr(ctx.monthlySalesRevenue)}, with COGS of ${formatInr(ctx.monthlyCogs)}, giving an estimated gross profit of ${formatInr(ctx.monthlyGrossProfit)}. After ${formatInr(ctx.monthlyExpensesTotal)} in operating expenses, estimated net profit is ${formatInr(ctx.monthlyNetProfitEstimate)}.`,
        highlights: [
          `Gross Profit: ${formatInr(ctx.monthlyGrossProfit)}`,
          `Estimated Net Profit: ${formatInr(ctx.monthlyNetProfitEstimate)}`,
          ...topProdHighlights,
        ],
        suggestedAction: "Open POS & Sales Reports",
        suggestedHref: "/vendor/pos",
        factsUsed: {
          monthlySalesRevenue: ctx.monthlySalesRevenue,
          monthlyCogs: ctx.monthlyCogs,
          monthlyGrossProfit: ctx.monthlyGrossProfit,
          monthlyExpensesTotal: ctx.monthlyExpensesTotal,
          monthlyNetProfitEstimate: ctx.monthlyNetProfitEstimate,
          topProductsByRevenue: ctx.topProductsByRevenue.slice(0, 5),
        },
      };
    }

    case "slow_moving_and_reorder": {
      const reorderHighlights = ctx.lowStockItems
        .slice(0, 4)
        .map(
          (i) =>
            `Reorder: ${i.productName} (${i.qtyAvailable} left, threshold ${i.threshold})`
        );
      const slowHighlights = ctx.slowMovingItems
        .slice(0, 4)
        .map(
          (i) => `Slow-moving: ${i.productName} (${i.qtyAvailable} in stock, 0 sales in 30d)`
        );

      if (reorderHighlights.length === 0 && slowHighlights.length === 0) {
        return {
          intent,
          answer: `No low-stock alerts or slow-moving products were detected in ${ctx.businessName}'s current inventory records.`,
          highlights: ["0 low-stock SKUs", "0 slow-moving SKUs with stock"],
          suggestedAction: "Review Inventory & Batches",
          suggestedHref: "/vendor/inventory",
          factsUsed: { lowStockCount: 0, slowMovingCount: 0 },
        };
      }

      return {
        intent,
        answer: `${ctx.businessName} has ${ctx.lowStockItems.length} low-stock/out-of-stock item(s) to consider reordering and ${ctx.slowMovingItems.length} stocked item(s) with zero recorded sales in the last 30 days.`,
        highlights: [...reorderHighlights, ...slowHighlights],
        suggestedAction: "Manage stock & supplier reorders",
        suggestedHref: "/vendor/purchases",
        factsUsed: {
          lowStockItems: ctx.lowStockItems.slice(0, 10),
          slowMovingItems: ctx.slowMovingItems.slice(0, 10),
        },
      };
    }

    case "services_and_staff": {
      if (ctx.topServicesByRevenue.length === 0) {
        return {
          intent,
          answer: `No completed service records are logged yet for ${ctx.businessName}. Record completed salon or car wash jobs to track top services and staff revenue.`,
          highlights: ["0 service records logged"],
          suggestedAction: "Open Services & Appointments",
          suggestedHref: "/vendor/services",
          factsUsed: { serviceCount: 0 },
        };
      }

      return {
        intent,
        answer: `Top revenue-generating services at ${ctx.businessName} based on recorded service logs:`,
        highlights: ctx.topServicesByRevenue
          .slice(0, 5)
          .map(
            (s) =>
              `${s.name}: ${formatInr(s.revenue)} (${s.count} service(s))`
          ),
        suggestedAction: "Inspect Staff Revenue & Service History",
        suggestedHref: "/vendor/services",
        factsUsed: { topServicesByRevenue: ctx.topServicesByRevenue },
      };
    }

    case "offers_and_loyalty": {
      if (ctx.topCouponsByUsage.length === 0) {
        return {
          intent,
          answer: `No coupon redemptions have been recorded yet at ${ctx.businessName}.`,
          highlights: ["0 coupon redemptions recorded"],
          suggestedAction: "Create or share coupons in Loyalty & Coupons",
          suggestedHref: "/vendor/loyalty",
          factsUsed: { couponCount: 0 },
        };
      }

      return {
        intent,
        answer: `Here are your recorded coupon performances at ${ctx.businessName}:`,
        highlights: ctx.topCouponsByUsage
          .slice(0, 5)
          .map(
            (c) => `${c.code} (${c.title}): redeemed ${c.usedCount} time(s)`
          ),
        suggestedAction: "Launch a targeted campaign with your top coupon",
        suggestedHref: "/vendor/campaigns",
        factsUsed: { topCouponsByUsage: ctx.topCouponsByUsage },
      };
    }

    default: {
      return {
        intent: "business_overview",
        answer: `Here is ${ctx.businessName}'s live snapshot from recorded data: ${formatInr(ctx.monthlySalesRevenue)} monthly sales revenue, ${formatInr(ctx.monthlyGrossProfit)} estimated gross profit, ${formatInr(ctx.monthlyExpensesTotal)} operating expenses, ${ctx.totalCustomers} CRM customers (${ctx.inactiveCustomersTotal} inactive 30d+), and ${ctx.expiringSoonItems.length} batches expiring within 30 days.`,
        highlights: [
          `Monthly Sales: ${formatInr(ctx.monthlySalesRevenue)} | Net Profit Est.: ${formatInr(ctx.monthlyNetProfitEstimate)}`,
          `Expiring within 30d: ${ctx.expiringSoonItems.length} | Low stock: ${ctx.lowStockItems.length}`,
          `Customers: ${ctx.totalCustomers} total (${ctx.inactiveCustomersTotal} inactive 30d+)`,
        ],
        suggestedAction: "View Business Overview",
        suggestedHref: "/vendor",
        factsUsed: {
          monthlySalesRevenue: ctx.monthlySalesRevenue,
          monthlyGrossProfit: ctx.monthlyGrossProfit,
          monthlyNetProfitEstimate: ctx.monthlyNetProfitEstimate,
          totalCustomers: ctx.totalCustomers,
          expiringSoonCount: ctx.expiringSoonItems.length,
        },
      };
    }
  }
}
