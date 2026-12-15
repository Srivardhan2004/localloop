export type CustomerSegment =
  | "new"
  | "regular"
  | "frequent"
  | "high_value"
  | "inactive"
  | "returning";

export const SEGMENT_LABELS: Record<CustomerSegment, string> = {
  new: "New",
  regular: "Regular",
  frequent: "Frequent",
  high_value: "High-Value",
  inactive: "Inactive (30d+)",
  returning: "Returning",
};

export interface CustomerSegmentInput {
  total_visits: number;
  total_spent: number;
  last_visit_at: string | null;
  first_visit_at: string;
  marketing_consent?: boolean;
}

export interface CustomerClassification {
  primarySegment: CustomerSegment;
  segments: CustomerSegment[];
  daysSinceLastVisit: number;
}

export function classifyCustomerSegments(
  input: CustomerSegmentInput,
  now = new Date()
): CustomerClassification {
  const referenceIso = input.last_visit_at ?? input.first_visit_at;
  const refMs = Date.parse(referenceIso);
  const daysSinceLastVisit = Number.isNaN(refMs)
    ? 0
    : Math.max(0, Math.floor((now.getTime() - refMs) / (1000 * 60 * 60 * 24)));

  const visits = Number(input.total_visits) || 0;
  const spent = Number(input.total_spent) || 0;
  const segments: CustomerSegment[] = [];

  if (visits <= 1) {
    segments.push("new");
  }
  if (visits >= 2) {
    segments.push("regular");
  }
  if (visits >= 2 && daysSinceLastVisit < 30) {
    segments.push("returning");
  }
  if (visits >= 5) {
    segments.push("frequent");
  }
  if (spent >= 5000) {
    segments.push("high_value");
  }
  if (daysSinceLastVisit >= 30) {
    segments.push("inactive");
  }

  let primarySegment: CustomerSegment = "new";
  if (segments.includes("inactive")) primarySegment = "inactive";
  else if (segments.includes("high_value")) primarySegment = "high_value";
  else if (segments.includes("frequent")) primarySegment = "frequent";
  else if (segments.includes("returning")) primarySegment = "returning";
  else if (segments.includes("regular")) primarySegment = "regular";

  return {
    primarySegment,
    segments,
    daysSinceLastVisit,
  };
}

export function computeCrmSummary(
  records: readonly CustomerSegmentInput[],
  now = new Date()
) {
  let returningCustomers = 0;
  let highValueCustomers = 0;
  let inactiveCustomers = 0;
  let optedInCustomers = 0;

  for (const rec of records) {
    const cls = classifyCustomerSegments(rec, now);
    if (cls.segments.includes("returning")) returningCustomers += 1;
    if (cls.segments.includes("high_value")) highValueCustomers += 1;
    if (cls.segments.includes("inactive")) inactiveCustomers += 1;
    if (rec.marketing_consent) optedInCustomers += 1;
  }

  return {
    totalCustomers: records.length,
    returningCustomers,
    highValueCustomers,
    inactiveCustomers,
    optedInCustomers,
  };
}
