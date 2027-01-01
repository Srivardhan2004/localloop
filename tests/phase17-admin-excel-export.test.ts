import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import readXlsxFile, { readSheet } from "read-excel-file/node";
import {
  buildXlsxWorkbook,
  sanitizeSheetName,
} from "../src/lib/export/xlsx.ts";

describe("Phase 17: Super Admin Multi-Sheet Excel (.xlsx) Export", () => {
  it("sanitizes sheet names to Excel's 31-char limit and allowed characters", () => {
    assert.equal(
      sanitizeSheetName("Businesses / Owners [2027]: Full*List?", 1),
      "Businesses Owners 2027 Full Lis"
    );
    assert.equal(sanitizeSheetName("   ", 2), "Sheet2");
  });

  it("builds a valid multi-sheet .xlsx workbook readable by read-excel-file", async () => {
    const buffer = buildXlsxWorkbook([
      {
        name: "Customers",
        headers: ["Customer Name", "Mobile", "Visits", "Spend (INR)", "Opt-In"],
        rows: [
          ["Ananya & Sons", "+919876543210", 4, 1850.5, true],
          ["Walk-in <Guest>", "+919000000001", 1, 250, false],
        ],
      },
      {
        name: "Businesses & Owners",
        headers: ["Business Name", "Owner Name", "City", "GMV"],
        rows: [["Sri Sai Kirana", "Ramesh", "Korutla", 54200]],
      },
      {
        name: "Business Staff",
        headers: ["Staff Name", "Role", "Business", "Permissions"],
        rows: [["Kiran", "Cashier", "Sri Sai Kirana", "Billing, Scan QR"]],
      },
    ]);

    assert.equal(buffer.subarray(0, 2).toString("utf8"), "PK");

    const tmpFile = path.join(
      os.tmpdir(),
      `localloop-test-${Date.now()}-${Math.random().toString(36).slice(2)}.xlsx`
    );
    await fs.writeFile(tmpFile, buffer);

    try {
      const sheets = await readXlsxFile(tmpFile);
      assert.deepEqual(
        sheets.map((s) => s.sheet),
        ["Customers", "Businesses & Owners", "Business Staff"]
      );

      const custRows = await readSheet(tmpFile, "Customers");
      assert.equal(custRows.length, 3);
      assert.deepEqual(custRows[0], [
        "Customer Name",
        "Mobile",
        "Visits",
        "Spend (INR)",
        "Opt-In",
      ]);
      assert.equal(custRows[1][0], "Ananya & Sons");
      assert.equal(custRows[1][2], 4);
      assert.equal(custRows[1][3], 1850.5);
      assert.equal(custRows[1][4], "Yes");
      assert.equal(custRows[2][0], "Walk-in <Guest>");

      const bizRows = await readSheet(tmpFile, "Businesses & Owners");
      assert.equal(bizRows.length, 2);
      assert.equal(bizRows[1][0], "Sri Sai Kirana");
      assert.equal(bizRows[1][3], 54200);

      const staffRows = await readSheet(tmpFile, "Business Staff");
      assert.equal(staffRows.length, 2);
      assert.equal(staffRows[1][0], "Kiran");
      assert.equal(staffRows[1][3], "Billing, Scan QR");
    } finally {
      await fs.unlink(tmpFile).catch(() => undefined);
    }
  });
});
