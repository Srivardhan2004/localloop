import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeIndianPhone, slugifyBusinessName } from "../src/lib/auth/phone.ts";
import {
  getDashboardPathForRoles,
  getPrimaryRole,
  getRequiredRoleForPath,
  hasRequiredRole,
} from "../src/lib/auth/roles.ts";
import { isAuthorizedSuperAdminIdentity } from "../src/lib/auth/super-admin.ts";
import {
  buildPhoneSimOtpText,
  buildPhoneSimStorageKey,
  filterOtpLogs,
  getPhoneSimGatewayConfig,
  getWhatsAppOtpGatewayConfig,
  hashPhoneSimOtp,
} from "../src/lib/messaging/phone-sim-otp-helpers.ts";
import {
  forgotPasswordResetSchema,
  forgotPasswordSendSchema,
  loginSchema,
  registerSchema,
  sendSignupOtpSchema,
} from "../src/lib/validators/auth.ts";

describe("Phase 1: Phone normalization & business slug helpers", () => {
  it("normalizes valid Indian mobile numbers to +91 E.164 format", () => {
    assert.equal(normalizeIndianPhone("9876543210"), "+919876543210");
    assert.equal(normalizeIndianPhone("09876543210"), "+919876543210");
    assert.equal(normalizeIndianPhone("91 98765-43210"), "+919876543210");
    assert.equal(normalizeIndianPhone("+91 98765 43210"), "+919876543210");
  });

  it("rejects invalid or non-mobile phone numbers", () => {
    assert.equal(normalizeIndianPhone("12345"), null);
    assert.equal(normalizeIndianPhone("5876543210"), null);
    assert.equal(normalizeIndianPhone("987654321012"), null);
  });

  it("slugifies business names cleanly", () => {
    assert.equal(slugifyBusinessName("Sri Sai Kirana & Mart!"), "sri-sai-kirana-mart");
    assert.equal(slugifyBusinessName("   "), "local-business");
  });
});

describe("Phase 1: RBAC route & role permissions", () => {
  it("maps protected paths to their exact required roles", () => {
    assert.equal(getRequiredRoleForPath("/admin"), "super_admin");
    assert.equal(getRequiredRoleForPath("/admin/approvals"), "super_admin");
    assert.equal(getRequiredRoleForPath("/vendor"), "business_owner");
    assert.equal(getRequiredRoleForPath("/vendor/inventory"), "business_owner");
    assert.equal(getRequiredRoleForPath("/employee"), "business_employee");
    assert.equal(getRequiredRoleForPath("/customer"), "customer");
    assert.equal(getRequiredRoleForPath("/login"), null);
    assert.equal(getRequiredRoleForPath("/register"), null);
  });

  it("enforces strict role isolation across the 4 dashboards", () => {
    assert.equal(hasRequiredRole(["customer"], "customer"), true);
    assert.equal(hasRequiredRole(["customer"], "business_owner"), false);
    assert.equal(hasRequiredRole(["customer"], "super_admin"), false);
    assert.equal(hasRequiredRole(["business_employee"], "business_owner"), false);
    assert.equal(hasRequiredRole(["business_owner"], "super_admin"), false);
    assert.equal(hasRequiredRole(["super_admin"], "super_admin"), true);
  });

  it("selects highest-priority dashboard route for a user's roles", () => {
    assert.equal(getPrimaryRole(["customer"]), "customer");
    assert.equal(getDashboardPathForRoles(["customer"]), "/customer");
    assert.equal(
      getDashboardPathForRoles(["customer", "business_owner"]),
      "/vendor"
    );
    assert.equal(
      getDashboardPathForRoles(["business_owner", "super_admin"]),
      "/admin"
    );
    assert.equal(getDashboardPathForRoles([]), "/unauthorized");
  });
});

describe("Phase 1: Registration & login input validation", () => {
  it("accepts valid customer registration and normalizes phone & email", () => {
    const parsed = registerSchema.safeParse({
      accountType: "customer",
      fullName: "Anitha Reddy",
      phone: "98765 43210",
      email: "Anitha@Example.com",
      otp: "123456",
      password: "Password123!",
      marketingOptIn: true,
    });

    assert.equal(parsed.success, true);
    if (parsed.success && parsed.data.accountType === "customer") {
      assert.equal(parsed.data.phone, "+919876543210");
      assert.equal(parsed.data.email, "anitha@example.com");
      assert.equal(parsed.data.marketingOptIn, true);
    }
  });

  it("accepts valid business owner registration", () => {
    const parsed = registerSchema.safeParse({
      accountType: "business_owner",
      fullName: "Ramesh Rao",
      phone: "+919123456789",
      email: "ramesh@kirana.in",
      otp: "654321",
      password: "StrongPass123",
      businessName: "Ramesh Kirana Store",
      categorySlug: "grocery",
      city: "Korutla",
      branchCount: 1,
    });

    assert.equal(parsed.success, true);
  });

  it("rejects unauthorized super_admin self-registration attempts", () => {
    const parsed = registerSchema.safeParse({
      accountType: "super_admin",
      fullName: "Attacker",
      phone: "9876543210",
      email: "evil@example.com",
      password: "Password123!",
    });

    assert.equal(parsed.success, false);
  });

  it("validates login credentials", () => {
    assert.equal(
      loginSchema.safeParse({ identifier: "9876543210", password: "Password123" })
        .success,
      true
    );
    assert.equal(
      loginSchema.safeParse({ identifier: "a", password: "short" }).success,
      false
    );
  });

  it("enforces OTP signup, forgot-password reset & exclusive super_admin identity", () => {
    assert.equal(
      registerSchema.safeParse({
        accountType: "user",
        fullName: "Dyavanapelli Srivardhan Simha",
        phone: "8919655002",
        email: "Srivardhandyavanapelli4@gmail.com",
        otpChannel: "sms",
        otp: "123456",
        password: "StrongPassword123",
      }).success,
      true
    );

    assert.equal(
      sendSignupOtpSchema.safeParse({
        email: "Owner@Example.com",
        phone: "9876543210",
        channel: "email",
      }).success,
      true
    );
    assert.equal(
      sendSignupOtpSchema.safeParse({
        phone: "8919655002",
        channel: "sms",
      }).success,
      true
    );
    assert.equal(
      forgotPasswordSendSchema.safeParse({
        action: "send",
        identifier: "8919655002",
        channel: "sms",
      }).success,
      true
    );
    assert.equal(
      forgotPasswordResetSchema.safeParse({
        action: "reset",
        identifier: "Srivardhandyavanapelli4@gmail.com",
        otp: "482910",
        newPassword: "NewStrongPassword1",
      }).success,
      true
    );
    assert.equal(
      forgotPasswordResetSchema.safeParse({
        action: "reset",
        identifier: "Srivardhandyavanapelli4@gmail.com",
        channel: "email",
        otp: "50767793",
        newPassword: "NewStrongPassword1",
      }).success,
      true
    );
    assert.equal(
      isAuthorizedSuperAdminIdentity(
        "Srivardhandyavanapelli4@gmail.com",
        "+918919655002"
      ),
      true
    );
    assert.equal(
      isAuthorizedSuperAdminIdentity("admin@localloop.in", "+919000000001"),
      false
    );
    assert.equal(
      isAuthorizedSuperAdminIdentity(
        "Srivardhandyavanapelli4@gmail.com",
        "+919999999999"
      ),
      false
    );
  });

  it("generates deterministic Phone-SIM (+918919655002) OTP keys, hashes & gateway defaults", () => {
    const gw = getPhoneSimGatewayConfig();
    assert.equal(gw.senderPhone, "+918919655002");

    const kLogin = buildPhoneSimStorageKey("login", "+919876543210");
    const kReset = buildPhoneSimStorageKey("reset", "+919876543210");
    assert.notEqual(kLogin, kReset);

    const h1 = hashPhoneSimOtp("login", "+919876543210", "482910");
    const h2 = hashPhoneSimOtp("login", "+919876543210", "482910");
    const hBad = hashPhoneSimOtp("login", "+919876543210", "999999");
    assert.equal(h1, h2);
    assert.notEqual(h1, hBad);

    const msg = buildPhoneSimOtpText({ purpose: "login", otp: "482910" });
    assert.match(msg, /482910/);
    assert.match(msg, /login/i);

    const waGw = getWhatsAppOtpGatewayConfig();
    assert.equal(typeof waGw.isConfigured, "boolean");
    assert.ok(
      [
        "openwa_otp",
        "webhook",
        "meta_cloud",
        "msg91",
        "bridge_queue",
        "unconfigured",
      ].includes(waGw.provider)
    );

    const sampleLogs = Array.from({ length: 25 }, (_, i) => ({
      purpose: i % 2 === 0 ? "login" : "reset",
      maskedPhone: i === 0 ? "+918****5002" : `+917****12${String(i).padStart(2, "0")}`,
      smsSent: true,
      whatsappSent: i !== 1,
      statusNote:
        i !== 1 ? "Auto-sent via SMS & WhatsApp" : "Auto-sent via SMS",
    }));
    assert.equal(filterOtpLogs(sampleLogs, "", "all").slice(0, 3).length, 3);
    assert.equal(filterOtpLogs(sampleLogs, "", "all").slice(0, 23).length, 23);
    assert.equal(filterOtpLogs(sampleLogs, "5002", "all").length, 1);
    assert.equal(filterOtpLogs(sampleLogs, "", "reset").length, 12);
    assert.equal(filterOtpLogs(sampleLogs, "whatsapp off", "all").length, 1);
  });
});
