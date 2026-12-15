import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addDaysToIsoDate,
  classifyMembershipRenewal,
  computeGymAnalytics,
} from "../src/lib/gym/metrics.ts";
import { checkMedicineSaleEligibility } from "../src/lib/medical/safeguards.ts";
import {
  checkInGymMemberSchema,
  createGymPlanSchema,
  createMedicineSchema,
  enrollGymMemberSchema,
} from "../src/lib/validators/phase11.ts";

describe("Phase 11: Gym membership renewals, referrals & analytics", () => {
  it("computes end dates cleanly and classifies renewal health", () => {
    assert.equal(addDaysToIsoDate("2026-12-01", 30), "2026-12-31");
    assert.equal(
      classifyMembershipRenewal("2026-12-20", "active", "2026-12-15").health,
      "expiring_soon"
    );
    assert.equal(
      classifyMembershipRenewal("2026-12-10", "active", "2026-12-15").health,
      "expired"
    );
    assert.equal(
      classifyMembershipRenewal("2027-02-01", "active", "2026-12-15").health,
      "active"
    );
  });

  it("computes active members, expiring renewals, today check-ins & revenue", () => {
    const stats = computeGymAnalytics({
      memberships: [
        { end_date: "2026-12-20", status: "active", amount_paid: 1500 },
        { end_date: "2027-03-01", status: "active", amount_paid: 4000 },
        { end_date: "2026-11-30", status: "active", amount_paid: 1200 },
      ],
      attendanceDates: ["2026-12-15", "2026-12-15", "2026-12-14"],
      todayIso: "2026-12-15",
    });

    assert.equal(stats.activeMembers, 2);
    assert.equal(stats.expiringWithin7Days, 1);
    assert.equal(stats.expiredMembers, 1);
    assert.equal(stats.todayCheckins, 2);
    assert.equal(stats.totalMembershipRevenue, 6700);
  });
});

describe("Phase 11: Medical store safeguards & Zod schemas", () => {
  it("blocks recalled and sale-restricted medicines and flags Rx schedules", () => {
    const recalled = checkMedicineSaleEligibility({
      medicineName: "Cough Syrup X",
      scheduleClass: "OTC",
      prescriptionRequired: false,
      saleRestricted: false,
      isRecalled: true,
    });
    assert.equal(recalled.allowed, false);

    const restricted = checkMedicineSaleEligibility({
      medicineName: "Controlled Med Y",
      scheduleClass: "Restricted",
      prescriptionRequired: true,
      saleRestricted: true,
      isRecalled: false,
    });
    assert.equal(restricted.allowed, false);

    const schedH = checkMedicineSaleEligibility({
      medicineName: "Azithromycin 500",
      scheduleClass: "Schedule H",
      prescriptionRequired: false,
      saleRestricted: false,
      isRecalled: false,
    });
    assert.equal(schedH.allowed, true);
    assert.equal(schedH.requiresPrescriptionVerification, true);
  });

  it("validates gym plans, enrollment, check-ins, and medicine registration", () => {
    assert.equal(
      createGymPlanSchema.safeParse({
        name: "Quarterly Pro",
        durationType: "quarterly",
        durationDays: 90,
        price: 3500,
      }).success,
      true
    );
    assert.equal(
      enrollGymMemberSchema.safeParse({
        memberName: "Karthik",
        memberPhone: "9876543210",
        planName: "Monthly",
        durationDays: 30,
        amountPaid: 1200,
      }).success,
      true
    );
    assert.equal(
      checkInGymMemberSchema.safeParse({
        membershipId: "11111111-1111-4111-8111-111111111111",
      }).success,
      true
    );
    assert.equal(
      createMedicineSchema.safeParse({
        name: "Dolo 650",
        manufacturer: "Micro Labs",
        batchNumber: "DL2601",
        expiryDate: "2027-06-30",
        purchaseCost: 22,
        mrp: 35,
        sellingPrice: 32,
        qty: 50,
        scheduleClass: "OTC",
      }).success,
      true
    );
  });
});
