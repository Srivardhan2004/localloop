import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  answerBusinessQuestionDeterministic,
  detectAssistantIntent,
  type GroundedBusinessContext,
} from "../src/lib/ai/assistant.ts";
import { askAssistantSchema } from "../src/lib/validators/phase12.ts";

const SAMPLE_CTX: GroundedBusinessContext = {
  businessName: "Sri Sai Kirana",
  categorySlug: "grocery",
  expiringSoonItems: [
    {
      productName: "Milk Packet 500ml",
      expiryDate: "2026-12-17",
      qtyAvailable: 12,
      daysLeft: 2,
    },
  ],
  expiredBatchCount: 1,
  lowStockItems: [
    { productName: "Toor Dal 1kg", qtyAvailable: 2, threshold: 5 },
  ],
  slowMovingItems: [{ productName: "Olive Oil 500ml", qtyAvailable: 8 }],
  totalCustomers: 40,
  returningCustomers: 16,
  inactiveCustomersTotal: 12,
  inactiveCustomersOptedIn: 7,
  monthlySalesRevenue: 85000,
  monthlyCogs: 64000,
  monthlyGrossProfit: 21000,
  monthlyExpensesTotal: 9500,
  monthlyNetProfitEstimate: 11500,
  monthlyPurchasesInvestment: 52000,
  topExpensesByCategory: [{ category: "Rent", amount: 6000 }],
  topProductsByRevenue: [{ name: "Sona Masoori Rice 25kg", revenue: 32500, qty: 26 }],
  topServicesByRevenue: [],
  topCouponsByUsage: [{ code: "WEEKEND10", title: "10% Off", usedCount: 14 }],
};

describe("Phase 12: AI Business Assistant grounding & intent", () => {
  it("detects natural-language business intents accurately", () => {
    assert.equal(
      detectAssistantIntent("Which products are about to expire?"),
      "expiring_products"
    );
    assert.equal(
      detectAssistantIntent("Which customers haven't visited in 30 days?"),
      "inactive_customers"
    );
    assert.equal(
      detectAssistantIntent("What is my estimated gross profit this month?"),
      "profit_and_top_products"
    );
  });

  it("answers strictly from recorded business context and handles missing data honestly", () => {
    const expiryReply = answerBusinessQuestionDeterministic(
      "Which products are about to expire?",
      SAMPLE_CTX
    );
    assert.match(expiryReply.answer, /1 batch\(es\) expiring/);
    assert.match(expiryReply.highlights[0], /Milk Packet 500ml/);
    assert.equal(expiryReply.suggestedHref, "/vendor/expiry");

    const emptyProfitReply = answerBusinessQuestionDeterministic(
      "What is my gross profit?",
      {
        ...SAMPLE_CTX,
        monthlySalesRevenue: 0,
        monthlyCogs: 0,
        monthlyGrossProfit: 0,
        monthlyNetProfitEstimate: -9500,
      }
    );
    assert.match(emptyProfitReply.answer, /No sales bills have been recorded/);
  });

  it("validates assistant question payload", () => {
    assert.equal(
      askAssistantSchema.safeParse({ question: "How much did I spend?" }).success,
      true
    );
    assert.equal(askAssistantSchema.safeParse({ question: "a" }).success, false);
  });
});
