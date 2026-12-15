export type ExpiryBucket =
  | "expired"
  | "expiring_3d"
  | "expiring_7d"
  | "expiring_15d"
  | "expiring_30d"
  | "healthy"
  | "none";

export interface BatchMetricInput {
  id: string;
  product_id: string;
  expiry_date: string | null;
  purchase_cost: number;
  mrp: number;
  selling_price: number;
  clearance_price: number | null;
  clearance_approved: boolean;
  qty_purchased: number;
  qty_available: number;
  qty_damaged: number;
  is_blocked: boolean;
}

export interface ProductMetricInput {
  id: string;
  low_stock_threshold: number;
  is_active: boolean;
}

export interface RetailInventoryMetrics {
  inventoryPurchaseCost: number;
  currentStockCost: number;
  stockAtSellingPrice: number;
  potentialGrossMargin: number;
  totalProducts: number;
  lowStockProducts: number;
  outOfStockProducts: number;
  expiringSoonBatches: number;
  expiredBatches: number;
  damagedUnits: number;
  expiryCounts: {
    expired: number;
    expiring_3d: number;
    expiring_7d: number;
    expiring_15d: number;
    expiring_30d: number;
  };
}

function toUtcMidnightMs(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

export function getTodayIsoDate(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getDaysUntilExpiry(
  expiryDate: string | null,
  todayIso = getTodayIsoDate()
): number | null {
  if (!expiryDate) return null;
  const diffMs = toUtcMidnightMs(expiryDate) - toUtcMidnightMs(todayIso);
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

export function getExpiryBucket(
  expiryDate: string | null,
  todayIso = getTodayIsoDate()
): ExpiryBucket {
  const days = getDaysUntilExpiry(expiryDate, todayIso);
  if (days === null) return "none";
  if (days < 0) return "expired";
  if (days <= 3) return "expiring_3d";
  if (days <= 7) return "expiring_7d";
  if (days <= 15) return "expiring_15d";
  if (days <= 30) return "expiring_30d";
  return "healthy";
}

/**
 * Suggests a clearance discount price for items approaching expiry.
 * Safety rule: NEVER suggests a clearance price for expired products.
 */
export function suggestClearanceDiscount(
  bucket: ExpiryBucket,
  sellingPrice: number,
  mrp: number
): { discountPercent: number; suggestedPrice: number } | null {
  if (bucket === "expired" || bucket === "healthy" || bucket === "none") {
    return null;
  }

  const basePrice = sellingPrice > 0 ? sellingPrice : mrp;
  if (basePrice <= 0) return null;

  const discountMap: Record<
    "expiring_3d" | "expiring_7d" | "expiring_15d" | "expiring_30d",
    number
  > = {
    expiring_3d: 25,
    expiring_7d: 20,
    expiring_15d: 15,
    expiring_30d: 10,
  };

  const discountPercent = discountMap[bucket];
  const suggestedPrice = Math.max(
    1,
    Math.round(basePrice * (1 - discountPercent / 100))
  );

  return { discountPercent, suggestedPrice };
}

/** Sorts batches in FEFO (First Expiry, First Out) order. */
export function sortBatchesFEFO<
  T extends { expiry_date: string | null; created_at?: string }
>(batches: readonly T[]): T[] {
  return [...batches].sort((a, b) => {
    if (a.expiry_date && b.expiry_date) {
      return a.expiry_date.localeCompare(b.expiry_date);
    }
    if (a.expiry_date) return -1;
    if (b.expiry_date) return 1;
    return (a.created_at ?? "").localeCompare(b.created_at ?? "");
  });
}

export function computeRetailInventoryMetrics(
  products: readonly ProductMetricInput[],
  batches: readonly BatchMetricInput[],
  todayIso = getTodayIsoDate()
): RetailInventoryMetrics {
  let inventoryPurchaseCost = 0;
  let currentStockCost = 0;
  let stockAtSellingPrice = 0;
  let damagedUnits = 0;

  const expiryCounts = {
    expired: 0,
    expiring_3d: 0,
    expiring_7d: 0,
    expiring_15d: 0,
    expiring_30d: 0,
  };

  const stockByProduct = new Map<string, number>();

  for (const batch of batches) {
    const purchased = Number(batch.qty_purchased) || 0;
    const available = Number(batch.qty_available) || 0;
    const damaged = Number(batch.qty_damaged) || 0;
    const cost = Number(batch.purchase_cost) || 0;
    const sellPrice =
      batch.clearance_approved && batch.clearance_price !== null
        ? Number(batch.clearance_price)
        : Number(batch.selling_price) || 0;

    inventoryPurchaseCost += purchased * cost;
    damagedUnits += damaged;

    const bucket = getExpiryBucket(batch.expiry_date, todayIso);
    const isSellableStock = !batch.is_blocked && bucket !== "expired";

    if (isSellableStock) {
      currentStockCost += available * cost;
      stockAtSellingPrice += available * sellPrice;
      stockByProduct.set(
        batch.product_id,
        (stockByProduct.get(batch.product_id) ?? 0) + available
      );
    }

    if (available > 0 || batch.is_blocked) {
      if (bucket === "expired") expiryCounts.expired += 1;
      else if (bucket === "expiring_3d") expiryCounts.expiring_3d += 1;
      else if (bucket === "expiring_7d") expiryCounts.expiring_7d += 1;
      else if (bucket === "expiring_15d") expiryCounts.expiring_15d += 1;
      else if (bucket === "expiring_30d") expiryCounts.expiring_30d += 1;
    }
  }

  let lowStockProducts = 0;
  let outOfStockProducts = 0;
  const activeProducts = products.filter((p) => p.is_active);

  for (const product of activeProducts) {
    const qty = stockByProduct.get(product.id) ?? 0;
    if (qty <= 0) {
      outOfStockProducts += 1;
    } else if (qty <= Number(product.low_stock_threshold)) {
      lowStockProducts += 1;
    }
  }

  const expiringSoonBatches =
    expiryCounts.expiring_3d +
    expiryCounts.expiring_7d +
    expiryCounts.expiring_15d +
    expiryCounts.expiring_30d;

  return {
    inventoryPurchaseCost: Math.round(inventoryPurchaseCost * 100) / 100,
    currentStockCost: Math.round(currentStockCost * 100) / 100,
    stockAtSellingPrice: Math.round(stockAtSellingPrice * 100) / 100,
    potentialGrossMargin:
      Math.round((stockAtSellingPrice - currentStockCost) * 100) / 100,
    totalProducts: activeProducts.length,
    lowStockProducts,
    outOfStockProducts,
    expiringSoonBatches,
    expiredBatches: expiryCounts.expired,
    damagedUnits: Math.round(damagedUnits * 100) / 100,
    expiryCounts,
  };
}
