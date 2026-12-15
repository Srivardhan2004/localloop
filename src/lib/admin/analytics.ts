export interface PlatformBusinessInput {
  id: string;
  category_name: string;
  approval_status: string;
  is_active: boolean;
  pilot_mode: boolean;
}

export interface PlatformSaleInput {
  business_id: string;
  total_amount: number;
  status: string;
}

export interface PlatformCustomerLinkInput {
  phone_e164: string;
  last_visit_at: string | null;
}

export interface CategoryBreakdownItem {
  categoryName: string;
  businessCount: number;
  approvedCount: number;
  gmvProcessed: number;
}

export interface PlatformOverviewAnalytics {
  totalBusinesses: number;
  approvedBusinesses: number;
  pendingBusinesses: number;
  suspendedBusinesses: number;
  pilotBusinesses: number;
  totalRegisteredCustomers: number;
  activeCustomers30d: number;
  totalTransactions: number;
  businessGmvProcessed: number;
  platformSubscriptionMrr: number;
  activeLoyaltyPrograms: number;
  totalLoyaltyCards: number;
  campaignsSent: number;
  categoryBreakdown: CategoryBreakdownItem[];
}

export function computePlatformAnalytics(params: {
  businesses: readonly PlatformBusinessInput[];
  sales: readonly PlatformSaleInput[];
  registeredCustomerCount: number;
  customerLinks: readonly PlatformCustomerLinkInput[];
  activeLoyaltyPrograms: number;
  totalLoyaltyCards: number;
  campaignsSent: number;
  subscriptionMrr?: number;
  now?: Date;
}): PlatformOverviewAnalytics {
  const now = params.now ?? new Date();
  const thirtyDaysAgoMs = now.getTime() - 30 * 24 * 60 * 60 * 1000;

  let approvedBusinesses = 0;
  let pendingBusinesses = 0;
  let suspendedBusinesses = 0;
  let pilotBusinesses = 0;

  const businessCategoryMap = new Map<string, string>();
  const categoryStats = new Map<string, CategoryBreakdownItem>();

  for (const b of params.businesses) {
    if (b.approval_status === "approved" && b.is_active) approvedBusinesses += 1;
    if (b.approval_status === "pending") pendingBusinesses += 1;
    if (b.approval_status === "suspended" || !b.is_active) suspendedBusinesses += 1;
    if (b.pilot_mode) pilotBusinesses += 1;

    const cat = b.category_name || "Uncategorized";
    businessCategoryMap.set(b.id, cat);

    const existing = categoryStats.get(cat) ?? {
      categoryName: cat,
      businessCount: 0,
      approvedCount: 0,
      gmvProcessed: 0,
    };
    existing.businessCount += 1;
    if (b.approval_status === "approved") existing.approvedCount += 1;
    categoryStats.set(cat, existing);
  }

  let totalTransactions = 0;
  let businessGmvProcessed = 0;

  for (const s of params.sales) {
    if (s.status === "void" || s.status === "refunded") continue;
    const amt = Number(s.total_amount) || 0;
    totalTransactions += 1;
    businessGmvProcessed += amt;

    const cat = businessCategoryMap.get(s.business_id);
    if (cat) {
      const entry = categoryStats.get(cat);
      if (entry) {
        entry.gmvProcessed += amt;
      }
    }
  }

  const activePhones = new Set<string>();
  for (const link of params.customerLinks) {
    if (!link.last_visit_at) continue;
    const ms = Date.parse(link.last_visit_at);
    if (!Number.isNaN(ms) && ms >= thirtyDaysAgoMs) {
      activePhones.add(link.phone_e164);
    }
  }

  const categoryBreakdown = Array.from(categoryStats.values()).sort(
    (a, b) => b.businessCount - a.businessCount || b.gmvProcessed - a.gmvProcessed
  );

  return {
    totalBusinesses: params.businesses.length,
    approvedBusinesses,
    pendingBusinesses,
    suspendedBusinesses,
    pilotBusinesses,
    totalRegisteredCustomers: params.registeredCustomerCount,
    activeCustomers30d: activePhones.size,
    totalTransactions,
    businessGmvProcessed: Math.round(businessGmvProcessed * 100) / 100,
    platformSubscriptionMrr: Math.round((params.subscriptionMrr ?? 0) * 100) / 100,
    activeLoyaltyPrograms: params.activeLoyaltyPrograms,
    totalLoyaltyCards: params.totalLoyaltyCards,
    campaignsSent: params.campaignsSent,
    categoryBreakdown,
  };
}
