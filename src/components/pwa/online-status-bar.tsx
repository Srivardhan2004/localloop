"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { RefreshCw, Wifi, WifiOff } from "lucide-react";
import {
  getOfflineQueueEventName,
  readOfflineQueue,
  syncOfflineBills,
} from "@/lib/pwa/offline-sync";

function subscribeOnlineStatus(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function OnlineStatusBar() {
  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    () => navigator.onLine,
    () => true
  );
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const refresh = () => setPendingCount(readOfflineQueue().length);
    refresh();

    const eventName = getOfflineQueueEventName();
    window.addEventListener(eventName, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(eventName, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  useEffect(() => {
    if (!isOnline || pendingCount === 0) return;
    let active = true;
    (async () => {
      setSyncing(true);
      try {
        await syncOfflineBills();
        if (active) setPendingCount(readOfflineQueue().length);
      } finally {
        if (active) setSyncing(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [isOnline, pendingCount]);

  async function handleManualSync() {
    if (!isOnline || syncing) return;
    setSyncing(true);
    try {
      await syncOfflineBills();
      setPendingCount(readOfflineQueue().length);
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium ${
          isOnline
            ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-200"
            : "border-orange-300 bg-orange-50 text-orange-700 dark:border-yellow-400/45 dark:bg-yellow-500/20 dark:text-yellow-300"
        }`}
      >
        {isOnline ? (
          <>
            <Wifi className="h-3 w-3" />
            Online
          </>
        ) : (
          <>
            <WifiOff className="h-3 w-3" />
            Offline Mode
          </>
        )}
      </span>

      {pendingCount > 0 && (
        <button
          type="button"
          onClick={() => void handleManualSync()}
          disabled={!isOnline || syncing}
          className="inline-flex items-center gap-1 rounded-full border border-blue-300 bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 hover:bg-blue-100 dark:border-yellow-400/45 dark:bg-purple-500/20 dark:text-yellow-300 dark:hover:bg-purple-500/30 disabled:opacity-60"
        >
          <RefreshCw className={`h-3 w-3 ${syncing ? "animate-spin" : ""}`} />
          {syncing
            ? "Syncing offline bills..."
            : `${pendingCount} Offline Bill(s) Pending Sync`}
        </button>
      )}
    </div>
  );
}
