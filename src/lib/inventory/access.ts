import {
  getCurrentUserContext,
  preferEmployeePortalActor,
} from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  computeRetailInventoryMetrics,
  getDaysUntilExpiry,
  getExpiryBucket,
  getTodayIsoDate,
  sortBatchesFEFO,
  suggestClearanceDiscount,
  type ExpiryBucket,
  type RetailInventoryMetrics,
} from "./metrics";

export interface InventoryActorContext {
  userId: string;
  businessId: string;
  businessName: string;
  categorySlug: string | null;
  isOwner: boolean;
  canManageInventory: boolean;
  canViewCostPrice: boolean;
}

export async function getInventoryActorContext(): Promise<
  | { ok: true; actor: InventoryActorContext }
  | { ok: false; status: 401 | 403 | 404; error: string }
> {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const useEmployeeCtx = await preferEmployeePortalActor(ctx);

  if (!useEmployeeCtx && hasRequiredRole(ctx.roles, "business_owner")) {
    const biz = ctx.ownedBusinesses[0];
    if (!biz) {
      return { ok: false, status: 404, error: "Business not found." };
    }
    return {
      ok: true,
      actor: {
        userId: ctx.userId,
        businessId: biz.id,
        businessName: biz.name,
        categorySlug: biz.category_slug,
        isOwner: true,
        canManageInventory: true,
        canViewCostPrice: true,
      },
    };
  }

  if (hasRequiredRole(ctx.roles, "business_employee")) {
    const emp = ctx.employeeAssignments.find((a) => a.status === "active");
    if (!emp) {
      return {
        ok: false,
        status: 403,
        error: "No active business staff assignment found.",
      };
    }
    return {
      ok: true,
      actor: {
        userId: ctx.userId,
        businessId: emp.business_id,
        businessName: emp.business_name,
        categorySlug: emp.category_slug,
        isOwner: false,
        canManageInventory: Boolean(emp.permissions?.can_manage_inventory),
        canViewCostPrice: Boolean(emp.permissions?.can_view_cost_price),
      },
    };
  }

  return { ok: false, status: 403, error: "Forbidden" };
}

export interface InventoryBatchView {
  id: string;
  product_id: string;
  variant_id: string;
  branch_id: string | null;
  branch_name: string;
  product_name: string;
  variant_name: string;
  unit: string;
  batch_number: string;
  supplier_name: string | null;
  manufactured_date: string | null;
  expiry_date: string | null;
  purchase_cost: number | null;
  mrp: number;
  selling_price: number;
  clearance_price: number | null;
  clearance_approved: boolean;
  qty_purchased: number;
  qty_available: number;
  qty_damaged: number;
  qty_returned: number;
  is_blocked: boolean;
  expiry_bucket: ExpiryBucket;
  days_until_expiry: number | null;
  suggested_clearance: { discountPercent: number; suggestedPrice: number } | null;
  created_at: string;
}

export interface InventoryProductView {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  brand: string | null;
  unit: string;
  category_name: string | null;
  has_variants: boolean;
  track_expiry: boolean;
  low_stock_threshold: number;
  total_available: number;
  variants: Array<{
    id: string;
    variant_name: string;
    size: string | null;
    colour: string | null;
    sku: string | null;
    barcode: string | null;
    purchase_cost: number | null;
    mrp: number;
    selling_price: number;
    available_qty: number;
  }>;
  batches: InventoryBatchView[];
}

export interface InventoryMovementView {
  id: string;
  product_name: string;
  variant_name: string;
  batch_number: string | null;
  movement_type: string;
  quantity_delta: number;
  reason: string | null;
  created_at: string;
}

export interface InventorySnapshot {
  metrics: RetailInventoryMetrics;
  products: InventoryProductView[];
  expiryQueue: InventoryBatchView[];
  movements: InventoryMovementView[];
  categories: Array<{ id: string; name: string; slug: string }>;
  branches: Array<{ id: string; name: string; is_primary: boolean }>;
  canManageInventory: boolean;
  canViewCostPrice: boolean;
  migrationMissing?: boolean;
}

export async function fetchBusinessInventorySnapshot(
  actor: InventoryActorContext
): Promise<InventorySnapshot> {
  const supabase = createAdminClient();
  const todayIso = getTodayIsoDate();

  const [
    productsRes,
    variantsRes,
    batchesRes,
    categoriesRes,
    branchesRes,
    movementsRes,
  ] = await Promise.all([
    supabase
      .from("products")
      .select(
        "id, name, sku, barcode, brand, unit, has_variants, track_expiry, low_stock_threshold, is_active, product_categories(name)"
      )
      .eq("business_id", actor.businessId)
      .eq("is_active", true)
      .order("created_at", { ascending: false }),
    supabase
      .from("product_variants")
      .select(
        "id, product_id, variant_name, size, colour, sku, barcode, purchase_cost, mrp, selling_price"
      )
      .eq("business_id", actor.businessId)
      .eq("is_active", true)
      .order("created_at", { ascending: true }),
    supabase
      .from("product_batches")
      .select(
        "id, product_id, variant_id, branch_id, batch_number, supplier_name, manufactured_date, expiry_date, purchase_cost, mrp, selling_price, clearance_price, clearance_approved, qty_purchased, qty_available, qty_damaged, qty_returned, is_blocked, created_at, business_branches(name)"
      )
      .eq("business_id", actor.businessId),
    supabase
      .from("product_categories")
      .select("id, name, slug")
      .eq("business_id", actor.businessId)
      .order("name", { ascending: true }),
    supabase
      .from("business_branches")
      .select("id, name, is_primary")
      .eq("business_id", actor.businessId)
      .eq("is_active", true)
      .order("is_primary", { ascending: false }),
    supabase
      .from("inventory_movements")
      .select(
        "id, movement_type, quantity_delta, reason, created_at, products(name), product_variants(variant_name), product_batches(batch_number)"
      )
      .eq("business_id", actor.businessId)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  if (productsRes.error) {
    return {
      metrics: computeRetailInventoryMetrics([], [], todayIso),
      products: [],
      expiryQueue: [],
      movements: [],
      categories: [],
      branches: [],
      canManageInventory: actor.canManageInventory,
      canViewCostPrice: actor.canViewCostPrice,
      migrationMissing: true,
    };
  }

  const rawProducts = productsRes.data ?? [];
  const rawVariants = variantsRes.data ?? [];
  const rawBatches = sortBatchesFEFO(batchesRes.data ?? []);

  const productMap = new Map(rawProducts.map((p) => [p.id, p]));
  const variantMap = new Map(rawVariants.map((v) => [v.id, v]));

  const metrics = computeRetailInventoryMetrics(
    rawProducts.map((p) => ({
      id: p.id,
      low_stock_threshold: Number(p.low_stock_threshold) || 0,
      is_active: p.is_active,
    })),
    rawBatches.map((b) => ({
      id: b.id,
      product_id: b.product_id,
      expiry_date: b.expiry_date,
      purchase_cost: Number(b.purchase_cost) || 0,
      mrp: Number(b.mrp) || 0,
      selling_price: Number(b.selling_price) || 0,
      clearance_price:
        b.clearance_price !== null ? Number(b.clearance_price) : null,
      clearance_approved: b.clearance_approved,
      qty_purchased: Number(b.qty_purchased) || 0,
      qty_available: Number(b.qty_available) || 0,
      qty_damaged: Number(b.qty_damaged) || 0,
      is_blocked: b.is_blocked,
    })),
    todayIso
  );

  // Redact cost metrics if employee lacks can_view_cost_price
  if (!actor.canViewCostPrice) {
    metrics.inventoryPurchaseCost = 0;
    metrics.currentStockCost = 0;
    metrics.potentialGrossMargin = 0;
  }

  const batchViews: InventoryBatchView[] = rawBatches.map((b) => {
    const prod = productMap.get(b.product_id);
    const variant = variantMap.get(b.variant_id);
    const branch = Array.isArray(b.business_branches)
      ? b.business_branches[0]
      : b.business_branches;

    const bucket = getExpiryBucket(b.expiry_date, todayIso);
    const days = getDaysUntilExpiry(b.expiry_date, todayIso);
    const isExpired = bucket === "expired";

    return {
      id: b.id,
      product_id: b.product_id,
      variant_id: b.variant_id,
      branch_id: b.branch_id,
      branch_name: branch?.name ?? "Main Branch",
      product_name: prod?.name ?? "Product",
      variant_name: variant?.variant_name ?? "Standard",
      unit: prod?.unit ?? "pcs",
      batch_number: b.batch_number,
      supplier_name: b.supplier_name,
      manufactured_date: b.manufactured_date,
      expiry_date: b.expiry_date,
      purchase_cost: actor.canViewCostPrice ? Number(b.purchase_cost) : null,
      mrp: Number(b.mrp),
      selling_price: Number(b.selling_price),
      clearance_price:
        b.clearance_price !== null ? Number(b.clearance_price) : null,
      clearance_approved: b.clearance_approved,
      qty_purchased: Number(b.qty_purchased),
      qty_available: Number(b.qty_available),
      qty_damaged: Number(b.qty_damaged),
      qty_returned: Number(b.qty_returned),
      is_blocked: b.is_blocked || isExpired,
      expiry_bucket: bucket,
      days_until_expiry: days,
      suggested_clearance:
        Number(b.qty_available) > 0 && !b.is_blocked
          ? suggestClearanceDiscount(bucket, Number(b.selling_price), Number(b.mrp))
          : null,
      created_at: b.created_at,
    };
  });

  const batchesByProduct = new Map<string, InventoryBatchView[]>();
  const availableByVariant = new Map<string, number>();

  for (const bv of batchViews) {
    const list = batchesByProduct.get(bv.product_id) ?? [];
    list.push(bv);
    batchesByProduct.set(bv.product_id, list);

    if (!bv.is_blocked && bv.expiry_bucket !== "expired") {
      availableByVariant.set(
        bv.variant_id,
        (availableByVariant.get(bv.variant_id) ?? 0) + bv.qty_available
      );
    }
  }

  const products: InventoryProductView[] = rawProducts.map((p) => {
    const cat = Array.isArray(p.product_categories)
      ? p.product_categories[0]
      : p.product_categories;
    const pVariants = rawVariants
      .filter((v) => v.product_id === p.id)
      .map((v) => ({
        id: v.id,
        variant_name: v.variant_name,
        size: v.size,
        colour: v.colour,
        sku: v.sku,
        barcode: v.barcode,
        purchase_cost: actor.canViewCostPrice ? Number(v.purchase_cost) : null,
        mrp: Number(v.mrp),
        selling_price: Number(v.selling_price),
        available_qty: availableByVariant.get(v.id) ?? 0,
      }));

    const pBatches = batchesByProduct.get(p.id) ?? [];
    const totalAvailable = pVariants.reduce(
      (sum, v) => sum + v.available_qty,
      0
    );

    return {
      id: p.id,
      name: p.name,
      sku: p.sku,
      barcode: p.barcode,
      brand: p.brand,
      unit: p.unit,
      category_name: cat?.name ?? null,
      has_variants: p.has_variants,
      track_expiry: p.track_expiry,
      low_stock_threshold: Number(p.low_stock_threshold),
      total_available: totalAvailable,
      variants: pVariants,
      batches: pBatches,
    };
  });

  const expiryQueue = batchViews.filter(
    (b) =>
      b.expiry_bucket !== "none" &&
      b.expiry_bucket !== "healthy" &&
      (b.qty_available > 0 || b.expiry_bucket === "expired")
  );

  const movements: InventoryMovementView[] = (movementsRes.data ?? []).map(
    (m) => {
      const p = Array.isArray(m.products) ? m.products[0] : m.products;
      const v = Array.isArray(m.product_variants)
        ? m.product_variants[0]
        : m.product_variants;
      const b = Array.isArray(m.product_batches)
        ? m.product_batches[0]
        : m.product_batches;
      return {
        id: m.id,
        product_name: p?.name ?? "Product",
        variant_name: v?.variant_name ?? "Standard",
        batch_number: b?.batch_number ?? null,
        movement_type: m.movement_type,
        quantity_delta: Number(m.quantity_delta),
        reason: m.reason,
        created_at: m.created_at,
      };
    }
  );

  return {
    metrics,
    products,
    expiryQueue,
    movements,
    categories: categoriesRes.data ?? [],
    branches: branchesRes.data ?? [],
    canManageInventory: actor.canManageInventory,
    canViewCostPrice: actor.canViewCostPrice,
  };
}
