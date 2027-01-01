"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  Bell,
  BellRing,
  CheckCheck,
  Gift,
  Receipt,
  ShoppingBag,
  Sparkles,
  X,
} from "lucide-react";
import { useLanguage } from "@/components/i18n/language-provider";
import type { LiveFeedAlert } from "@/app/api/notifications/feed/route";
import type { AppRole } from "@/lib/auth/roles";

interface LivePopupToast {
  id: string;
  title: string;
  message: string;
  type: LiveFeedAlert["type"];
  href: string;
  businessName: string;
}

const SEEN_STORAGE_KEY = "localloop_seen_popup_ids_v1";
const PROMPT_DISMISS_KEY = "localloop_notif_prompt_dismissed_v1";

function playGentleChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(660, now);
    osc1.frequency.exponentialRampToValueAtTime(880, now + 0.14);
    gain1.gain.setValueAtTime(0.06, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.3);
  } catch {
    // Browser autoplay policy may block audio before interaction
  }
}

async function dispatchNativeOsNotification(alert: LivePopupToast) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && "showNotification" in reg) {
        await reg.showNotification(alert.title, {
          body: `${alert.businessName}: ${alert.message}`,
          icon: "/icon-192.png",
          badge: "/icon-192.png",
          tag: alert.id,
          data: { url: alert.href },
        });
        return;
      }
    }
    const notif = new Notification(alert.title, {
      body: `${alert.businessName}: ${alert.message}`,
      icon: "/icon-192.png",
      tag: alert.id,
    });
    notif.onclick = () => {
      window.focus();
      window.location.href = alert.href;
    };
  } catch {
    // Fallback cleanly to in-app Swiggy popup only
  }
}

export function LiveNotificationCenter({ role }: { role: AppRole }) {
  const router = useRouter();
  const { t } = useLanguage();
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    "default"
  );
  const [dismissedPrompt, setDismissedPrompt] = useState(true);
  const [alerts, setAlerts] = useState<LiveFeedAlert[]>([]);
  const [toasts, setToasts] = useState<LivePopupToast[]>([]);
  const [trayOpen, setTrayOpen] = useState(false);

  const initialSyncedRef = useRef(false);
  const seenIdsRef = useRef<Set<string>>(new Set());

  const showLivePopup = useCallback(
    (item: LivePopupToast, playSound = true) => {
      setToasts((prev) => {
        if (prev.some((t) => t.id === item.id)) return prev;
        return [item, ...prev].slice(0, 3);
      });
      if (playSound) playGentleChime();
      void dispatchNativeOsNotification(item);

      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
      }, 7000);
    },
    []
  );

  const loadFeed = useCallback(
    async (triggerPopupsForNew: boolean) => {
      try {
        const res = await fetch(
          `/api/notifications/feed?role=${encodeURIComponent(role)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const json = (await res.json()) as { ok?: boolean; alerts?: LiveFeedAlert[] };
        const incoming = json.alerts ?? [];
        setAlerts(incoming);

        if (seenIdsRef.current.size === 0) {
          try {
            const raw = sessionStorage.getItem(SEEN_STORAGE_KEY);
            if (raw) {
              seenIdsRef.current = new Set(JSON.parse(raw) as string[]);
            }
          } catch {
            // ignore storage errors
          }
        }

        const freshNewItems: LiveFeedAlert[] = [];
        for (const item of incoming) {
          if (!seenIdsRef.current.has(item.id)) {
            seenIdsRef.current.add(item.id);
            if (triggerPopupsForNew) {
              freshNewItems.push(item);
            } else if (
              !item.isRead &&
              Date.now() - new Date(item.createdAt).getTime() < 90_000
            ) {
              // Newly created alert within 90s even on initial page transition
              freshNewItems.push(item);
            }
          }
        }

        try {
          sessionStorage.setItem(
            SEEN_STORAGE_KEY,
            JSON.stringify(Array.from(seenIdsRef.current).slice(-80))
          );
        } catch {
          // ignore
        }

        if (freshNewItems.length > 0) {
          const top = freshNewItems[0];
          showLivePopup(top, true);
        }
        initialSyncedRef.current = true;
      } catch {
        // Offline / network quiet failure
      }
    },
    [role, showLivePopup]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncTimer = window.setTimeout(() => {
      if (!("Notification" in window)) {
        setPermission("unsupported");
        setDismissedPrompt(true);
      } else {
        setPermission(Notification.permission);
        const wasDismissed =
          sessionStorage.getItem(PROMPT_DISMISS_KEY) === "1" ||
          Notification.permission !== "default";
        setDismissedPrompt(wasDismissed);
      }
      void loadFeed(false);
    }, 0);

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadFeed(initialSyncedRef.current);
      }
    }, 12000);

    function handleCustomEvent(ev: Event) {
      const custom = ev as CustomEvent<Partial<LivePopupToast>>;
      const detail = custom.detail;
      if (!detail?.title || !detail?.message) return;
      showLivePopup(
        {
          id: detail.id || `evt-${Date.now()}`,
          title: detail.title,
          message: detail.message,
          type: detail.type || "system",
          href: detail.href || "/",
          businessName: detail.businessName || "LocalLoop",
        },
        true
      );
    }

    window.addEventListener("localloop-notify", handleCustomEvent);
    return () => {
      window.clearTimeout(syncTimer);
      clearInterval(interval);
      window.removeEventListener("localloop-notify", handleCustomEvent);
    };
  }, [loadFeed, showLivePopup]);

  async function requestNotificationPermission() {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      setDismissedPrompt(true);
      sessionStorage.setItem(PROMPT_DISMISS_KEY, "1");

      if (result === "granted") {
        showLivePopup(
          {
            id: `perm-ok-${Date.now()}`,
            title: "Live LocalLoop Popups Enabled!",
            message:
              "You will now see instant popups on screen for receipts, offers, and bookings.",
            type: "system",
            href:
              role === "customer"
                ? "/customer/notifications"
                : role === "business_employee"
                  ? "/employee/appointments"
                  : "/vendor/campaigns",
            businessName: "LocalLoop Alerts",
          },
          true
        );
      }
    } catch {
      setDismissedPrompt(true);
    }
  }

  async function handleOpenAlert(alert: LivePopupToast | LiveFeedAlert) {
    setToasts((prev) => prev.filter((t) => t.id !== alert.id));
    setTrayOpen(false);
    try {
      await fetch("/api/notifications/feed", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId: alert.id }),
      });
    } catch {
      // non-blocking
    }
    router.push(alert.href);
  }

  async function handleMarkAllRead() {
    setAlerts((prev) => prev.map((a) => ({ ...a, isRead: true })));
    try {
      await fetch("/api/notifications/feed", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAllRead: true }),
      });
    } catch {
      // non-blocking
    }
  }

  const unreadCount = alerts.filter((a) => !a.isRead).length;

  function renderIcon(type: LiveFeedAlert["type"]) {
    switch (type) {
      case "receipt":
        return <Receipt className="h-4 w-4 text-emerald-500" />;
      case "offer":
        return <Gift className="h-4 w-4 text-orange-500" />;
      case "order":
        return <ShoppingBag className="h-4 w-4 text-indigo-500" />;
      default:
        return <Sparkles className="h-4 w-4 text-amber-500" />;
    }
  }

  return (
    <>
      {/* Header Bell Trigger */}
      <div className="no-print relative">
        <button
          type="button"
          onClick={() => setTrayOpen((v) => !v)}
          className="relative flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white/90 px-3 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-indigo-400 dark:border-purple-500/30 dark:bg-slate-900/90 dark:text-slate-100 cursor-pointer"
          aria-label="Open notifications"
        >
          {unreadCount > 0 ? (
            <BellRing className="h-4 w-4 text-orange-500 animate-pulse" />
          ) : (
            <Bell className="h-4 w-4 text-indigo-600 dark:text-yellow-400" />
          )}
          <span className="hidden sm:inline">{t("alerts")}</span>
          {unreadCount > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-orange-500 px-1 text-[10px] font-bold text-white">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>

        {trayOpen &&
          typeof document !== "undefined" &&
          createPortal(
            <div className="fixed right-3 top-16 z-[9999] w-[min(92vw,370px)] rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-purple-500/45 dark:bg-slate-950">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
              <div>
                <p className="text-sm font-bold">LocalLoop Alerts</p>
                <p className="text-[11px] text-slate-500">
                  {permission === "granted"
                    ? "Screen & phone popups ON"
                    : permission === "denied"
                      ? "Browser popups blocked (in-app popups still ON)"
                      : "Enable browser popups for background alerts"}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-indigo-600 hover:bg-indigo-50 dark:text-yellow-300 dark:hover:bg-slate-900 cursor-pointer"
                  >
                    <CheckCheck className="h-3.5 w-3.5" /> Read all
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTrayOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {permission === "default" && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-orange-300/70 bg-orange-50 px-3 py-2 text-xs text-orange-950 dark:border-yellow-500/40 dark:bg-yellow-500/10 dark:text-yellow-100">
                <span>Allow Swiggy-style popups?</span>
                <button
                  type="button"
                  onClick={() => void requestNotificationPermission()}
                  className="rounded-lg bg-orange-500 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-orange-600 cursor-pointer"
                >
                  Allow
                </button>
              </div>
            )}

            <div className="mt-2 max-h-72 space-y-2 overflow-y-auto pr-1">
              {alerts.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No new notifications right now.
                </p>
              ) : (
                alerts.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => void handleOpenAlert(a)}
                    className={`flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition hover:border-indigo-400 cursor-pointer ${
                      a.isRead
                        ? "border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/50"
                        : "border-orange-300/70 bg-orange-50/70 dark:border-yellow-500/35 dark:bg-purple-950/40"
                    }`}
                  >
                    <div className="mt-0.5 rounded-lg bg-white p-1.5 shadow-2xs dark:bg-slate-900">
                      {renderIcon(a.type)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold">{a.title}</p>
                      <p className="line-clamp-2 text-[11px] text-slate-600 dark:text-slate-300">
                        {a.message}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        {a.businessName} ·{" "}
                        {new Date(a.createdAt).toLocaleTimeString("en-IN", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>,
            document.body
          )}
      </div>

      {/* Swiggy-Style Permission Banner (asks cleanly on default state) */}
      {permission === "default" && !dismissedPrompt && (
        <div className="no-print fixed bottom-20 left-3 right-3 z-50 mx-auto max-w-md rounded-2xl border border-orange-300 bg-white p-3.5 shadow-2xl dark:border-yellow-400/50 dark:bg-slate-950 md:bottom-5 md:left-auto md:right-5">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-blue-600 text-white shadow-md">
              <BellRing className="h-5 w-5" />
            </div>
            <div className="flex-1 text-xs">
              <p className="font-bold text-slate-900 dark:text-white">
                {t("allowNotificationsTitle")}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                {t("allowNotificationsDesc")}
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void requestNotificationPermission()}
                  className="rounded-xl bg-gradient-to-r from-blue-600 to-orange-500 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:opacity-95 cursor-pointer"
                >
                  {t("allowNotificationsBtn")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDismissedPrompt(true);
                    sessionStorage.setItem(PROMPT_DISMISS_KEY, "1");
                  }}
                  className="rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 cursor-pointer"
                >
                  {t("notNow")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Swiggy-Style Floating Screen Popup Toasts */}
      {toasts.length > 0 && (
        <div className="no-print fixed left-3 right-3 top-3 z-50 mx-auto flex max-w-md flex-col gap-2 md:left-auto md:right-5 md:top-5">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              onClick={() => void handleOpenAlert(toast)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  void handleOpenAlert(toast);
                }
              }}
              className="ll-undo-toast flex cursor-pointer items-start gap-3 rounded-2xl border-2 border-orange-400/80 bg-white/98 p-3.5 shadow-2xl backdrop-blur-md transition hover:scale-[1.01] dark:border-yellow-400/70 dark:bg-slate-950/98"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 dark:bg-purple-900/50">
                {renderIcon(toast.type)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[10px] font-extrabold uppercase tracking-wider text-orange-600 dark:text-yellow-400">
                    {toast.businessName} · LIVE ALERT
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setToasts((prev) => prev.filter((t) => t.id !== toast.id));
                    }}
                    className="rounded-md p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Dismiss popup"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-0.5 text-xs font-bold text-slate-900 dark:text-white">
                  {toast.title}
                </p>
                <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600 dark:text-slate-300">
                  {toast.message}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
