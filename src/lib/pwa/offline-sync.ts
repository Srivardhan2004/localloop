export interface OfflineQueuedBill {
  id: string;
  idempotencyKey: string;
  createdAt: string;
  businessName: string;
  customerName: string;
  customerPhone: string;
  paymentMethod: string;
  grandTotal: number;
  payload: Record<string, unknown>;
}

const OFFLINE_QUEUE_KEY = "localloop_offline_pos_queue_v1";
const OFFLINE_EVENT = "localloop:offline-queue-changed";

function notifyQueueChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(OFFLINE_EVENT));
  }
}

export function getOfflineQueueEventName(): string {
  return OFFLINE_EVENT;
}

export function readOfflineQueue(): OfflineQueuedBill[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueuedBill[]) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineBill(bill: OfflineQueuedBill): OfflineQueuedBill[] {
  const current = readOfflineQueue();
  const next = [
    ...current.filter((b) => b.idempotencyKey !== bill.idempotencyKey),
    bill,
  ];
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota error
    }
    notifyQueueChange();
  }
  return next;
}

export function removeOfflineBill(id: string): OfflineQueuedBill[] {
  const next = readOfflineQueue().filter((b) => b.id !== id);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
    notifyQueueChange();
  }
  return next;
}

export function cacheOfflineJson(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`localloop_cache_${key}`, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function readOfflineJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`localloop_cache_${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function syncOfflineBills(): Promise<{
  syncedCount: number;
  failedCount: number;
  remainingCount: number;
}> {
  const queue = readOfflineQueue();
  if (queue.length === 0) {
    return { syncedCount: 0, failedCount: 0, remainingCount: 0 };
  }

  let syncedCount = 0;
  let failedCount = 0;
  const remaining: OfflineQueuedBill[] = [];

  for (const item of queue) {
    try {
      const res = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item.payload),
      });
      if (res.ok || res.status === 409) {
        syncedCount += 1;
      } else if (res.status >= 400 && res.status < 500) {
        // Drop permanent validation conflicts cleanly after counting
        failedCount += 1;
      } else {
        remaining.push(item);
        failedCount += 1;
      }
    } catch {
      remaining.push(item);
      failedCount += 1;
    }
  }

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
    } catch {
      // Ignore storage error
    }
    notifyQueueChange();
  }

  return {
    syncedCount,
    failedCount,
    remainingCount: remaining.length,
  };
}
