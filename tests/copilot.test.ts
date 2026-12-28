import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  answerAdminCopilot,
  answerCustomerCopilot,
  answerEmployeeCopilot,
  parseInventoryInsertCommand,
} from "../src/lib/ai/copilot.ts";
import { copilotRequestSchema } from "../src/lib/validators/copilot.ts";
import { readOfflineQueue } from "../src/lib/pwa/offline-sync.ts";
import { buildSupervisorReport } from "../src/lib/ai/supervisor.ts";
import { getRequiredRoleForPath } from "../src/lib/auth/roles.ts";
import {
  adminUpdateCustomRequestSchema,
  createCustomBusinessRequestSchema,
} from "../src/lib/custom-requests/store.ts";
import {
  isDuplicateBillDispatch,
  sendInvoiceRequestSchema,
  updateVendorWhatsAppSchema,
} from "../src/lib/whatsapp/multi-tenant.ts";

describe("Phase 14+: Universal Role-Aware AI Copilot", () => {
  it("parses natural-language inventory insertion commands cleanly", () => {
    const parsed = parseInventoryInsertCommand(
      "insert product Tata Salt 1kg cost 20 mrp 28 price 25 qty 30 expiry 2027-06-30"
    );
    assert.equal(parsed.isInsertIntent, true);
    if (parsed.isInsertIntent && parsed.ok) {
      assert.equal(parsed.product.name, "Tata Salt 1kg");
      assert.equal(parsed.product.purchaseCost, 20);
      assert.equal(parsed.product.mrp, 28);
      assert.equal(parsed.product.sellingPrice, 25);
      assert.equal(parsed.product.qty, 30);
      assert.equal(parsed.product.expiryDate, "2027-06-30");
    } else {
      assert.fail("Expected ok inventory command parse");
    }

    const incomplete = parseInventoryInsertCommand("insert product Sugar");
    assert.equal(incomplete.isInsertIntent, true);
    if (incomplete.isInsertIntent) {
      assert.equal(incomplete.ok, false);
    }
  });

  it("answers customer reward and application questions accurately", () => {
    const reply = answerCustomerCopilot(
      "What is my reward and where is it applied?",
      {
        customerName: "Anitha",
        phone: "+919000000004",
        totalSpent: 5420,
        totalSavings: 175,
        billsCount: 7,
        cards: [
          {
            businessName: "Sri Sai Kirana Mart",
            programName: "Kirana Rewards",
            programType: "points_based",
            currentValue: 14,
            targetValue: 10,
            rewardTitle: "₹50 Loyalty Cashback Voucher",
            cardCode: "LL-KIRANA-ANITHA01",
            availableRewards: ["₹50 Loyalty Cashback Voucher"],
          },
        ],
        coupons: [
          {
            businessName: "Sri Sai Kirana Mart",
            code: "WEEKEND10",
            title: "10% Off",
            discountLabel: "10% off",
            minOrderAmount: 300,
          },
        ],
        unreadNotificationsCount: 1,
        latestNotificationTitle: "Weekend Clearance",
      }
    );

    assert.match(reply.answer, /1 unlocked loyalty reward/);
    assert.match(reply.highlights[0], /LL-KIRANA-ANITHA01/);
  });

  it("enforces employee cost/profit restrictions and answers admin metrics", () => {
    const empBlocked = answerEmployeeCopilot("What is the profit margin?", {
      employeeName: "Suresh",
      businessName: "Sri Sai Kirana Mart",
      permissions: {
        can_bill: true,
        can_scan_qr: true,
        can_register_customers: true,
        can_manage_appointments: false,
        can_manage_inventory: true,
        can_view_cost_price: false,
        can_view_reports: false,
      },
      lowStockNames: ["Toor Dal 1 kg"],
      expiringSoonNames: ["Fresh Cow Milk 500 ml"],
      recentBillsCount: 7,
    });
    assert.match(empBlocked.answer, /restricted to the Business Owner/);

    const adminReply = answerAdminCopilot(
      "How many businesses are pending approval?",
      {
        totalBusinesses: 2,
        approvedBusinesses: 1,
        pendingBusinesses: [{ name: "Glamour Glow Salon", city: "Korutla" }],
        totalCustomers: 1,
        businessGmvProcessed: 12000,
        platformMrr: 0,
        openTicketsCount: 1,
        openTicketSubjects: ["Barcode setup"],
      }
    );
    assert.match(adminReply.answer, /1 pending approval/);
    assert.match(adminReply.highlights[0], /Glamour Glow Salon/);
  });

  it("guides Super Admin across businesses, customers, SMS/WhatsApp & offline mode", () => {
    const tourReply = answerAdminCopilot(
      "Explain everything and guide me step by step",
      {
        totalBusinesses: 4,
        approvedBusinesses: 3,
        pendingBusinesses: [{ name: "New Kirana", city: "Hyderabad" }],
        totalCustomers: 12,
        crmWalkInCustomers: 8,
        businessGmvProcessed: 85000,
        platformMrr: 2997,
        openTicketsCount: 2,
        openTicketSubjects: ["UPI QR update"],
        smsGatewayActive: true,
        whatsappGatewayActive: true,
        recentCustomers: [
          {
            name: "Anitha",
            phone: "+919000000004",
            shopsCount: 2,
            visits: 6,
            spent: 4500,
          },
        ],
      }
    );
    assert.match(tourReply.answer, /Super Admin Command Center/i);
    assert.equal(tourReply.highlights.length >= 4, true);

    const custReply = answerAdminCopilot("Show customer details & top spenders", {
      totalBusinesses: 4,
      approvedBusinesses: 3,
      pendingBusinesses: [],
      totalCustomers: 12,
      crmWalkInCustomers: 8,
      businessGmvProcessed: 85000,
      platformMrr: 2997,
      openTicketsCount: 0,
      openTicketSubjects: [],
      recentCustomers: [
        {
          name: "Anitha",
          phone: "+919000000004",
          shopsCount: 2,
          visits: 6,
          spent: 4500,
        },
      ],
    });
    assert.match(custReply.answer, /12 registered customer/i);
    assert.match(custReply.highlights[0], /Anitha/);
    assert.deepEqual(readOfflineQueue(), []);
  });

  it("validates copilot request payloads", () => {
    assert.equal(
      copilotRequestSchema.safeParse({
        question: "Insert product Sugar",
        structuredProduct: {
          name: "Sugar 1kg",
          purchaseCost: 38,
          mrp: 48,
          sellingPrice: 44,
          qty: 20,
        },
      }).success,
      true
    );
  });

  it("builds App Supervisor telemetry & protects Custom Client Desk routes", () => {
    assert.equal(getRequiredRoleForPath("/admin/custom-desk"), "super_admin");

    const rep = buildSupervisorReport({
      geminiConfigured: false,
      geminiModel: "gemini-2.5-flash",
      dbReachable: true,
      smsConfigured: true,
      whatsappConfigured: true,
      whatsappProvider: "openwa_otp",
      queuedWhatsAppCount: 0,
      pendingBusinessCount: 0,
      pendingSubscriptionCount: 0,
      openTicketCount: 0,
      openCustomRequestCount: 2,
    });
    assert.equal(rep.overallStatus, "warning");
    assert.equal(rep.canDoNow.length >= 3, true);
    assert.equal(rep.cannotDoAlone.length >= 3, true);

    const customReq = createCustomBusinessRequestSchema.safeParse({
      ownerName: "Ramesh Kumar",
      businessName: "Sri Laxmi Tiles",
      phone: "9876543210",
      city: "Korutla",
      branchesNeeded: 2,
      staffNeeded: 8,
      requestedModules: ["inventory", "pos"],
      message: "Need multi-branch tile billing and GST invoice flow",
    });
    assert.equal(customReq.success, true);
    if (customReq.success) {
      assert.equal(customReq.data.phone, "+919876543210");
    }

    assert.equal(
      adminUpdateCustomRequestSchema.safeParse({
        id: "creq_12345",
        action: "create_business",
        status: "implementing",
        adminNotes: "Priority onboarding client",
      }).success,
      true
    );
  });

  it("enforces multi-tenant WhatsApp vendor isolation & duplicate billId guard", () => {
    const vendorId = "11111111-1111-4111-8111-111111111111";
    const otherVendorId = "22222222-2222-4222-8222-222222222222";

    const logs = [
      {
        id: "log-1",
        businessId: vendorId,
        billId: "BILL_101",
        customerName: "Rahul",
        customerPhoneE164: "+919876543210",
        modeUsed: "vendor_linked" as const,
        status: "sent" as const,
        providerNote: "Sent",
        createdAt: new Date().toISOString(),
      },
    ];

    assert.equal(isDuplicateBillDispatch(logs, vendorId, "BILL_101"), true);
    assert.equal(isDuplicateBillDispatch(logs, vendorId, "BILL_102"), false);
    assert.equal(isDuplicateBillDispatch(logs, otherVendorId, "BILL_101"), false);

    assert.equal(
      sendInvoiceRequestSchema.safeParse({
        vendorId,
        billId: "BILL_101",
        customer: { name: "Rahul", phone: "9876543210" },
        invoiceUrl: "https://localloop-two-red.vercel.app/receipt/123",
      }).success,
      true
    );

    assert.equal(
      updateVendorWhatsAppSchema.safeParse({
        mode: "vendor_cloud_api",
        vendorPhoneE164: "9876543210",
        cloudPhoneNumberId: "1234567890",
        autoSendReceipts: true,
        requireCustomerConsent: true,
      }).success,
      true
    );
  });
});
