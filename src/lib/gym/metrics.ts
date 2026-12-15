export function addDaysToIsoDate(isoDate: string, days: number): string {
  const parts = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(parts[0], (parts[1] || 1) - 1, parts[2] || 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export type MembershipHealthStatus =
  | "active"
  | "expiring_soon"
  | "expired"
  | "cancelled";

export function classifyMembershipRenewal(
  endDateIso: string,
  status: string,
  todayIso = new Date().toISOString().slice(0, 10)
): { health: MembershipHealthStatus; daysRemaining: number } {
  if (status === "cancelled") {
    return { health: "cancelled", daysRemaining: 0 };
  }

  const endMs = Date.parse(`${endDateIso}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  const daysRemaining = Number.isNaN(endMs) || Number.isNaN(todayMs)
    ? 0
    : Math.floor((endMs - todayMs) / (1000 * 60 * 60 * 24));

  if (status === "expired" || daysRemaining < 0) {
    return { health: "expired", daysRemaining };
  }
  if (daysRemaining <= 7) {
    return { health: "expiring_soon", daysRemaining };
  }
  return { health: "active", daysRemaining };
}

export function computeGymAnalytics(params: {
  memberships: ReadonlyArray<{
    end_date: string;
    status: string;
    amount_paid: number;
  }>;
  attendanceDates: readonly string[];
  todayIso?: string;
}) {
  const todayIso = params.todayIso ?? new Date().toISOString().slice(0, 10);

  let activeMembers = 0;
  let expiringWithin7Days = 0;
  let expiredMembers = 0;
  let totalMembershipRevenue = 0;

  for (const m of params.memberships) {
    totalMembershipRevenue += Number(m.amount_paid) || 0;
    const { health } = classifyMembershipRenewal(m.end_date, m.status, todayIso);
    if (health === "active" || health === "expiring_soon") {
      activeMembers += 1;
    }
    if (health === "expiring_soon") {
      expiringWithin7Days += 1;
    }
    if (health === "expired") {
      expiredMembers += 1;
    }
  }

  const todayCheckins = params.attendanceDates.filter(
    (d) => d.slice(0, 10) === todayIso
  ).length;

  return {
    totalMemberships: params.memberships.length,
    activeMembers,
    expiringWithin7Days,
    expiredMembers,
    todayCheckins,
    totalMembershipRevenue: Math.round(totalMembershipRevenue * 100) / 100,
  };
}
