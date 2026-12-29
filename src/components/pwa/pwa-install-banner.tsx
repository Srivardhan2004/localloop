"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, RefreshCw, Share, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "localloop_pwa_install_dismissed";
const emptySubscribe = () => () => {};

function getBrowserEnvSnapshot(): string {
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone ===
      true;

  const ua = window.navigator.userAgent;
  const ios =
    /iPad|iPhone|iPod/.test(ua) &&
    !(window as Window & { MSStream?: unknown }).MSStream;

  let dismissed = false;
  try {
    dismissed = window.sessionStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    dismissed = false;
  }

  return `${standalone ? "1" : "0"}|${ios ? "1" : "0"}|${dismissed ? "1" : "0"}`;
}

export function PwaInstallBanner() {
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installedNow, setInstalledNow] = useState(false);
  const [dismissedNow, setDismissedNow] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);

  const envSnapshot = useSyncExternalStore(
    emptySubscribe,
    getBrowserEnvSnapshot,
    () => "1|0|0"
  );
  const [standaloneFlag, iosFlag, dismissedFlag] = envSnapshot.split("|");
  const isStandalone = standaloneFlag === "1" || installedNow;
  const isIosSafari = iosFlag === "1" && !isStandalone;
  const isDismissed = dismissedFlag === "1" || dismissedNow;

  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in navigator) {
      let refreshing = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (refreshing) return;
        refreshing = true;
        window.location.reload();
      });

      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then((reg) => {
          void reg.update();
          reg.addEventListener("updatefound", () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener("statechange", () => {
              if (
                installing.state === "installed" &&
                navigator.serviceWorker.controller
              ) {
                setUpdateReady(true);
              }
            });
          });
        })
        .catch(() => undefined);
    }

    function onBeforeInstallPrompt(e: Event) {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    }

    function onAppInstalled() {
      setInstallPrompt(null);
      setInstalledNow(true);
    }

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  async function handleInstall() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const result = await installPrompt.userChoice;
    if (result.outcome === "accepted") {
      setInstallPrompt(null);
      setInstalledNow(true);
    }
  }

  function handleDismiss() {
    setDismissedNow(true);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore storage access errors
    }
  }

  if (updateReady) {
    return (
      <div className="fixed bottom-5 left-5 z-40 flex items-center gap-2.5 rounded-2xl border border-blue-200 bg-white/95 px-4 py-2.5 text-xs text-slate-900 shadow-2xl backdrop-blur-md dark:border-purple-500/45 dark:bg-[#100b1a]/95 dark:text-white">
        <RefreshCw className="h-4 w-4 text-orange-500 dark:text-yellow-400" />
        <span>A newer LocalLoop version is ready.</span>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="ll-cta-primary rounded-lg px-3 py-1 font-bold cursor-pointer"
        >
          Update Now
        </button>
      </div>
    );
  }

  if (isStandalone || isDismissed || (!installPrompt && !isIosSafari)) {
    return null;
  }

  return (
    <div className="fixed bottom-5 left-5 z-40 max-w-xs rounded-2xl border border-blue-200 bg-white/95 p-3.5 text-xs text-slate-900 shadow-2xl shadow-slate-900/15 backdrop-blur-md dark:border-purple-500/45 dark:bg-[#100b1a]/95 dark:text-white dark:shadow-black/70">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <div className="ll-logo-badge flex h-8 w-8 shrink-0 items-center justify-center rounded-xl">
            <Smartphone className="h-4 w-4" />
          </div>
          <div className="space-y-1">
            <p className="font-bold leading-tight text-slate-900 dark:text-white">
              Install LocalLoop App
            </p>
            {installPrompt ? (
              <p className="text-[11px] leading-snug text-slate-600 dark:text-[#d8ceeb]">
                Add to your phone home screen as a real app — auto-updates
                whenever we deploy!
              </p>
            ) : (
              <p className="text-[11px] leading-snug text-slate-600 dark:text-[#d8ceeb]">
                Tap{" "}
                <Share className="inline h-3 w-3 text-blue-600 dark:text-yellow-400" />{" "}
                <strong>Share</strong> → <strong>Add to Home Screen</strong>{" "}
                on iPhone to install.
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install banner"
          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-900 dark:text-[#9e8ec2] dark:hover:bg-white/10 dark:hover:text-white cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {installPrompt && (
        <div className="mt-2.5 flex justify-end">
          <button
            type="button"
            onClick={() => void handleInstall()}
            className="ll-cta-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Install Physical App
          </button>
        </div>
      )}
    </div>
  );
}
