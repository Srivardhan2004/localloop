import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { getRequiredRoleForPath, hasRequiredRole } from "../src/lib/auth/roles.ts";
import {
  checkRateLimit,
  resetRateLimitBucketsForTest,
} from "../src/lib/security/rate-limit.ts";

describe("Phase 14: Rate limiter & security hardening", () => {
  it("enforces sliding-window request limits and resets after window expiry", () => {
    resetRateLimitBucketsForTest();
    const key = "login:127.0.0.1";
    const t0 = 1_700_000_000_000;

    assert.equal(checkRateLimit(key, 2, 60_000, t0).allowed, true);
    assert.equal(checkRateLimit(key, 2, 60_000, t0 + 1000).allowed, true);

    const blocked = checkRateLimit(key, 2, 60_000, t0 + 2000);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds > 0);

    const reset = checkRateLimit(key, 2, 60_000, t0 + 61_000);
    assert.equal(reset.allowed, true);
  });

  it("blocks cross-role access across Admin, Vendor, Employee & Customer dashboards", () => {
    assert.equal(getRequiredRoleForPath("/admin/subscriptions"), "super_admin");
    assert.equal(getRequiredRoleForPath("/vendor/billing"), "business_owner");
    assert.equal(getRequiredRoleForPath("/employee/gym"), "business_employee");
    assert.equal(getRequiredRoleForPath("/customer"), "customer");

    assert.equal(hasRequiredRole(["customer"], "business_owner"), false);
    assert.equal(hasRequiredRole(["business_employee"], "super_admin"), false);
    assert.equal(hasRequiredRole(["business_owner"], "super_admin"), false);
  });

  it("never references server-only secrets inside client components", () => {
    const componentsDir = path.resolve(process.cwd(), "src/components");
    const stack = [componentsDir];
    const forbidden = [
      "SUPABASE_SERVICE_ROLE_KEY",
      "RAZORPAY_KEY_SECRET",
      "RAZORPAY_WEBHOOK_SECRET",
      "GEMINI_API_KEY",
      "WHATSAPP_ACCESS_TOKEN",
    ];

    while (stack.length > 0) {
      const current = stack.pop()!;
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
          const content = fs.readFileSync(full, "utf8");
          for (const secretName of forbidden) {
            assert.equal(
              content.includes(secretName),
              false,
              `Forbidden server secret ${secretName} found in ${full}`
            );
          }
        }
      }
    }
  });
});
