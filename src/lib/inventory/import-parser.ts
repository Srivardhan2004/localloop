export interface ParsedImportRow {
  rowNumber: number;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  brand: string;
  unit: string;
  size: string;
  colour: string;
  batchNumber: string;
  supplierName: string;
  purchaseCost: number;
  mrp: number;
  sellingPrice: number;
  quantity: number;
  expiryDate: string | null;
}

/** Parses CSV text (handles quoted fields and commas inside quotes). */
export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  const normalized = csvText.replace(/^\uFEFF/, "");

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(field.trim());
      if (row.some((cell) => cell !== "")) rows.push(row);
      row = [];
      field = "";
      i += 1;
    } else if (ch === "\n" || ch === "\r") {
      row.push(field.trim());
      if (row.some((cell) => cell !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell !== "")) {
    rows.push(row);
  }

  return rows;
}

function normalizeHeader(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function parseNumberCell(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  const cleaned = String(value ?? "")
    .replace(/[₹,\s]/g, "")
    .trim();
  if (!cleaned) return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

/**
 * Parses quantity cells that may contain both number and unit, e.g. "46 PCS" or "1,128 SQFT".
 */
export function parseQuantityAndUnit(value: unknown): {
  quantity: number;
  unit: string | null;
} {
  if (typeof value === "number" && Number.isFinite(value)) {
    return { quantity: value, unit: null };
  }
  const raw = String(value ?? "").trim();
  if (!raw) return { quantity: 0, unit: null };

  const match = raw.match(/^([\d,]+(?:\.\d+)?)\s*([a-zA-Z][a-zA-Z0-9./_-]{0,23})?$/);
  if (match) {
    const qty = Number(match[1].replace(/,/g, ""));
    const unit = match[2] ? match[2].trim().toLowerCase() : null;
    return {
      quantity: Number.isFinite(qty) ? qty : 0,
      unit,
    };
  }

  return { quantity: parseNumberCell(raw), unit: null };
}

export function parseFlexibleDateCell(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, "0");
    const d = String(value.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  const raw = String(value).trim();
  if (!raw) return null;

  // YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return raw;
  }

  // DD-MM-YYYY or DD/MM/YYYY
  const dmy = raw.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  }

  return null;
}

const HEADER_ALIASES: Record<string, keyof ParsedImportRow> = {
  product_name: "name",
  product: "name",
  name: "name",
  item_name: "name",
  item: "name",
  sku: "sku",
  code: "sku",
  item_code: "sku",
  product_code: "sku",
  barcode: "barcode",
  category: "category",
  brand: "brand",
  unit: "unit",
  uom: "unit",
  size: "size",
  colour: "colour",
  color: "colour",
  batch: "batchNumber",
  batch_number: "batchNumber",
  batch_no: "batchNumber",
  supplier: "supplierName",
  supplier_name: "supplierName",
  purchase_cost: "purchaseCost",
  cost_price: "purchaseCost",
  cost: "purchaseCost",
  mrp: "mrp",
  selling_price: "sellingPrice",
  selling_unit: "sellingPrice",
  selling_per_unit: "sellingPrice",
  unit_price: "sellingPrice",
  rate: "sellingPrice",
  price: "sellingPrice",
  sale_price: "sellingPrice",
  quantity: "quantity",
  qty: "quantity",
  qty_on_hand: "quantity",
  quantity_on_hand: "quantity",
  qty_available: "quantity",
  on_hand: "quantity",
  stock: "quantity",
  stock_purchased: "quantity",
  expiry_date: "expiryDate",
  expiry: "expiryDate",
};

/**
 * Maps spreadsheet rows (first row = headers) into structured product records.
 */
export function mapSpreadsheetRowsToProducts(
  rows: readonly (readonly unknown[])[]
): { items: ParsedImportRow[]; errors: string[] } {
  if (rows.length < 2) {
    return {
      items: [],
      errors: ["Spreadsheet must contain a header row and at least 1 product row."],
    };
  }

  const headers = rows[0].map(normalizeHeader);
  const items: ParsedImportRow[] = [];
  const errors: string[] = [];

  for (let r = 1; r < rows.length; r += 1) {
    const rawRow = rows[r];
    if (!rawRow || rawRow.every((c) => String(c ?? "").trim() === "")) {
      continue;
    }

    const record: ParsedImportRow = {
      rowNumber: r + 1,
      name: "",
      sku: "",
      barcode: "",
      category: "",
      brand: "",
      unit: "pcs",
      size: "",
      colour: "",
      batchNumber: "BATCH-01",
      supplierName: "",
      purchaseCost: 0,
      mrp: 0,
      sellingPrice: 0,
      quantity: 0,
      expiryDate: null,
    };

    let hasExplicitUnit = false;

    for (let c = 0; c < headers.length; c += 1) {
      const target = HEADER_ALIASES[headers[c]];
      if (!target) continue;
      const cell = rawRow[c];

      if (target === "quantity") {
        const parsedQty = parseQuantityAndUnit(cell);
        record.quantity = parsedQty.quantity;
        if (parsedQty.unit && !hasExplicitUnit) {
          record.unit = parsedQty.unit;
        }
      } else if (
        target === "purchaseCost" ||
        target === "mrp" ||
        target === "sellingPrice"
      ) {
        record[target] = parseNumberCell(cell);
      } else if (target === "expiryDate") {
        record.expiryDate = parseFlexibleDateCell(cell);
      } else if (target !== "rowNumber") {
        const strVal = String(cell ?? "").trim();
        if (strVal) {
          record[target] = strVal;
          if (target === "unit") hasExplicitUnit = true;
        }
      }
    }

    if (!record.name) {
      errors.push(`Row ${r + 1}: Missing Product Name.`);
      continue;
    }

    if (record.sellingPrice <= 0 && record.mrp > 0) {
      record.sellingPrice = record.mrp;
    }
    if (record.mrp <= 0 && record.sellingPrice > 0) {
      record.mrp = record.sellingPrice;
    }

    items.push(record);
  }

  return { items, errors };
}

export const SAMPLE_IMPORT_CSV = [
  "Product Name,SKU,Barcode,Category,Brand,Unit,Size,Colour,Batch Number,Supplier,Purchase Cost,MRP,Selling Price,Quantity,Expiry Date",
  "Rice 25 kg,RICE-25KG,8901234567890,Grains & Staples,Sona Masoori,bag,,,B-2026-01,ABC Traders,1000,1400,1250,20,30-01-2027",
  "Full Cream Milk 1L,MILK-1L,8901234567891,Dairy,Vijaya,pack,,,M-DEC-15,Vijaya Dairy,52,64,60,30,2026-12-18",
  "Cotton Crew T-Shirt,TSHIRT-M-BLUE,8901234567892,Menswear,LocalWear,pcs,M,Blue,APP-01,Surat Wholesale,220,499,399,15,",
].join("\n");
