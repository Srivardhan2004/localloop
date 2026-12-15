import { getTodayIsoDate } from "../inventory/metrics.ts";

export function normalizeVehicleRegistration(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-_]/g, "").toUpperCase();
  if (!/^[A-Z0-9]{4,15}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export interface ServiceRecordInput {
  staff_name: string | null;
  service_price: number;
  consumable_cost: number;
  feedback_rating: number | null;
  performed_at: string;
}

export interface AppointmentInput {
  scheduled_at: string;
  status: string;
}

export interface ConsumablePurchaseInput {
  purchase_cost: number;
}

export interface ServiceAnalyticsSummary {
  totalServicesCompleted: number;
  totalServiceRevenue: number;
  totalConsumableCostUsed: number;
  totalConsumablesPurchased: number;
  appointmentsToday: number;
  pendingAppointments: number;
  averageRating: number | null;
  staffLeaderboard: Array<{
    staffName: string;
    servicesCount: number;
    revenue: number;
  }>;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeServiceAnalytics(input: {
  records: readonly ServiceRecordInput[];
  appointments: readonly AppointmentInput[];
  consumables: readonly ConsumablePurchaseInput[];
  todayIso?: string;
}): ServiceAnalyticsSummary {
  const todayIso = input.todayIso ?? getTodayIsoDate();

  let totalServiceRevenue = 0;
  let totalConsumableCostUsed = 0;
  let ratingSum = 0;
  let ratingCount = 0;

  const staffMap = new Map<string, { servicesCount: number; revenue: number }>();

  for (const r of input.records) {
    const price = Number(r.service_price) || 0;
    const cCost = Number(r.consumable_cost) || 0;
    totalServiceRevenue += price;
    totalConsumableCostUsed += cCost;

    if (r.feedback_rating !== null && r.feedback_rating >= 1 && r.feedback_rating <= 5) {
      ratingSum += r.feedback_rating;
      ratingCount += 1;
    }

    const staff = r.staff_name?.trim() || "Unassigned";
    const prev = staffMap.get(staff) ?? { servicesCount: 0, revenue: 0 };
    staffMap.set(staff, {
      servicesCount: prev.servicesCount + 1,
      revenue: round2(prev.revenue + price),
    });
  }

  let appointmentsToday = 0;
  let pendingAppointments = 0;
  for (const a of input.appointments) {
    if (a.status === "scheduled" || a.status === "in_progress") {
      pendingAppointments += 1;
      if (a.scheduled_at.slice(0, 10) === todayIso) {
        appointmentsToday += 1;
      }
    }
  }

  const totalConsumablesPurchased = input.consumables.reduce(
    (sum, c) => sum + (Number(c.purchase_cost) || 0),
    0
  );

  const staffLeaderboard = Array.from(staffMap.entries())
    .map(([staffName, stats]) => ({ staffName, ...stats }))
    .sort((a, b) => b.revenue - a.revenue);

  return {
    totalServicesCompleted: input.records.length,
    totalServiceRevenue: round2(totalServiceRevenue),
    totalConsumableCostUsed: round2(totalConsumableCostUsed),
    totalConsumablesPurchased: round2(totalConsumablesPurchased),
    appointmentsToday,
    pendingAppointments,
    averageRating: ratingCount > 0 ? round2(ratingSum / ratingCount) : null,
    staffLeaderboard,
  };
}
