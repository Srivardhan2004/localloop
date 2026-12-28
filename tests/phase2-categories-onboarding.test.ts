import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getCategoryBlueprint,
  getPermittedEmployeeTiles,
  resolveCategoryDashboardKind,
} from "../src/lib/business/categories.ts";
import {
  adminBusinessDecisionSchema,
  createBranchSchema,
  inviteEmployeeSchema,
  updateBusinessProfileSchema,
  updateEmployeeSchema,
} from "../src/lib/validators/phase2.ts";

describe("Phase 2: Category dashboard routing", () => {
  it("maps business category slugs to their dedicated dashboard blueprints", () => {
    assert.equal(resolveCategoryDashboardKind("grocery"), "retail_grocery");
    assert.equal(resolveCategoryDashboardKind("supermarket"), "retail_grocery");
    assert.equal(resolveCategoryDashboardKind("clothing"), "retail_clothing");
    assert.equal(resolveCategoryDashboardKind("salon"), "salon");
    assert.equal(resolveCategoryDashboardKind("car_wash"), "car_wash");
    assert.equal(resolveCategoryDashboardKind("gym"), "gym");
    assert.equal(resolveCategoryDashboardKind("medical"), "medical");
    assert.equal(resolveCategoryDashboardKind("restaurant_cafe"), "food_local");

    assert.equal(
      getCategoryBlueprint("grocery").badgeLabel,
      "Retail & Expiry Workspace"
    );
    assert.equal(
      getCategoryBlueprint("car_wash").badgeLabel,
      "Car Wash Workspace"
    );
  });

  it("filters employee tiles strictly by granted permissions and adapts labels by category", () => {
    const tiles = getPermittedEmployeeTiles(
      {
        can_bill: true,
        can_scan_qr: true,
        can_register_customers: false,
        can_manage_appointments: false,
        can_manage_inventory: false,
        can_view_cost_price: false,
        can_view_reports: false,
      },
      "car_wash"
    );

    assert.equal(tiles.length, 2);
    assert.equal(tiles[0].title, "Create Wash Bill");
    assert.equal(tiles[1].title, "Scan Customer Loyalty QR");
    assert.equal(
      tiles.some((t) => t.key === "can_view_cost_price"),
      false
    );
  });

  it("keeps sidebar nav items free of duplicate hrefs or keys across all categories", () => {
    const slugs = [
      "grocery",
      "supermarket",
      "clothing",
      "electronics",
      "salon",
      "car_wash",
      "gym",
      "medical",
      "restaurant_cafe",
    ];
    for (const slug of slugs) {
      const nav = getCategoryBlueprint(slug).defaultNav;
      const hrefs = nav.map((n) => n.href);
      const keys = nav.map((n) => `${n.label}-${n.href}`);
      assert.equal(new Set(hrefs).size, hrefs.length, `Duplicate href in ${slug}`);
      assert.equal(new Set(keys).size, keys.length, `Duplicate key in ${slug}`);
    }
  });
});

describe("Phase 2: Business onboarding, branches, staff & admin validators", () => {
  it("validates business profile updates and normalizes phone + pincode", () => {
    const valid = updateBusinessProfileSchema.safeParse({
      name: "Sri Sai Kirana Mart",
      phone: "9876543210",
      city: "Korutla",
      state: "Telangana",
      pincode: "505326",
      address: "Main Road",
      taxEnabled: true,
      loyaltyEnabled: true,
    });
    assert.equal(valid.success, true);
    if (valid.success) {
      assert.equal(valid.data.phone, "+919876543210");
    }

    const badPin = updateBusinessProfileSchema.safeParse({
      name: "Sri Sai Kirana Mart",
      phone: "9876543210",
      city: "Korutla",
      pincode: "123",
    });
    assert.equal(badPin.success, false);
  });

  it("validates branch creation and employee invitation payloads", () => {
    assert.equal(
      createBranchSchema.safeParse({
        name: "Bus Stand Branch",
        address: "Korutla",
        phone: "9123456789",
      }).success,
      true
    );

    const emp = inviteEmployeeSchema.safeParse({
      fullName: "Kiran Staff",
      email: "Kiran@Shop.in",
      phone: "9876501234",
      password: "Password123",
      roleTitle: "Cashier",
      branchId: null,
      permissions: {
        can_bill: true,
        can_scan_qr: true,
        can_register_customers: true,
        can_manage_appointments: false,
        can_manage_inventory: false,
        can_view_cost_price: false,
        can_view_reports: false,
      },
    });
    assert.equal(emp.success, true);
    if (emp.success) {
      assert.equal(emp.data.email, "kiran@shop.in");
      assert.equal(emp.data.phone, "+919876501234");
    }
  });

  it("validates Super Admin approval actions", () => {
    assert.equal(
      adminBusinessDecisionSchema.safeParse({ action: "approve" }).success,
      true
    );
    assert.equal(
      adminBusinessDecisionSchema.safeParse({
        action: "suspend",
        reason: "Duplicate listing",
      }).success,
      true
    );
    assert.equal(
      adminBusinessDecisionSchema.safeParse({ action: "delete_everything" })
        .success,
      false
    );
  });

  it("validates staff allocation, temp disable, block, and unblock payloads", () => {
    for (const accessAction of [
      "activate",
      "temp_disable",
      "block",
      "unblock",
    ]) {
      assert.equal(
        updateEmployeeSchema.safeParse({
          accessAction,
          branchId: "11111111-1111-4111-8111-111111111111",
          roleTitle: "Senior Cashier",
        }).success,
        true
      );
    }

    assert.equal(
      updateEmployeeSchema.safeParse({
        accessAction: "invalid_mode",
      }).success,
      false
    );
  });
});
