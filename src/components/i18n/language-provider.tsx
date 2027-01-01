"use client";

import * as React from "react";
import {
  getLanguageMeta,
  isValidLanguageCode,
  LANGUAGE_EVENT,
  LANGUAGE_STORAGE_KEY,
  type LanguageCode,
} from "@/lib/i18n/languages";
import {
  getTranslation,
  translateExactPhrase,
  translateSidebarLabel,
  type TranslationCatalog,
} from "@/lib/i18n/translations";

interface LanguageContextValue {
  language: LanguageCode;
  setLanguage: (next: LanguageCode) => void;
  t: (key: keyof TranslationCatalog) => string;
  translateNav: (label: string) => string;
  isRtl: boolean;
}

const LanguageContext = React.createContext<LanguageContextValue>({
  language: "en",
  setLanguage: () => {},
  t: (key) => getTranslation("en", key),
  translateNav: (label) => label,
  isRtl: false,
});

function readStoredLanguage(): LanguageCode {
  if (typeof window === "undefined") return "en";
  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return isValidLanguageCode(saved) ? saved : "en";
  } catch {
    return "en";
  }
}

function applyLanguageToDom(next: LanguageCode) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.lang = next;
  root.dataset.lang = next;
}

function subscribeLanguage(callback: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (!e.key || e.key === LANGUAGE_STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(LANGUAGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(LANGUAGE_EVENT, callback);
  };
}

// ============================================================================
// React-Safe Whole-App Text Translator (in-place Text.nodeValue updates only)
// Never inserts/removes DOM nodes, so React reconciliation stays 100% crash-free.
// ============================================================================
const ORIGINAL_TEXT_MAP = new WeakMap<Text, string>();
const APPLIED_TEXT_MAP = new WeakMap<Text, string>();
const CACHE_STORAGE_PREFIX = "localloop_tr_cache_v1_";

function readTranslationCache(lang: LanguageCode): Record<string, string> {
  if (typeof window === "undefined" || lang === "en") return {};
  try {
    const raw = window.localStorage.getItem(`${CACHE_STORAGE_PREFIX}${lang}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, string>)
      : {};
  } catch {
    return {};
  }
}

function writeTranslationCache(
  lang: LanguageCode,
  updates: Record<string, string>
) {
  if (typeof window === "undefined" || lang === "en") return;
  try {
    const existing = readTranslationCache(lang);
    const merged = { ...existing, ...updates };
    // Cap cache around 800 entries per language to keep storage tiny
    const entries = Object.entries(merged);
    const trimmed =
      entries.length > 800
        ? Object.fromEntries(entries.slice(entries.length - 800))
        : merged;
    window.localStorage.setItem(
      `${CACHE_STORAGE_PREFIX}${lang}`,
      JSON.stringify(trimmed)
    );
  } catch {
    // ignore storage quota errors
  }
}

function shouldSkipElement(el: Element | null): boolean {
  if (!el) return true;
  if (
    el.closest(
      ".notranslate, script, style, noscript, code, pre, svg, textarea, select, option"
    )
  ) {
    return true;
  }
  return false;
}

function isTranslatableCore(core: string): boolean {
  if (core.length < 2 || core.length > 350) return false;
  if (!/[A-Za-z]{2,}/.test(core)) return false;
  // Skip brand lockups, URLs, emails, phone numbers, currency-only codes
  if (
    core === "LocalLoop" ||
    core === "LOCAL" ||
    core === "LOOP" ||
    core === "LL" ||
    core === "POS" ||
    core === "UPI" ||
    core === "QR" ||
    core === "OTP" ||
    core.includes("@") ||
    core.startsWith("http://") ||
    core.startsWith("https://") ||
    /^\+?\d[\d\s-]{6,}$/.test(core)
  ) {
    return false;
  }
  return true;
}

function preserveWhitespace(raw: string, translatedCore: string): string {
  const leadMatch = raw.match(/^\s*/);
  const trailMatch = raw.match(/\s*$/);
  const lead = leadMatch ? leadMatch[0] : "";
  const trail = trailMatch ? trailMatch[0] : "";
  return `${lead}${translatedCore}${trail}`;
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const language = React.useSyncExternalStore<LanguageCode>(
    subscribeLanguage,
    readStoredLanguage,
    () => "en"
  );

  React.useEffect(() => {
    applyLanguageToDom(language);
  }, [language]);

  React.useEffect(() => {
    if (typeof document === "undefined") return;

    let cancelled = false;
    let debounceTimer: number | null = null;
    const inflightSet = new Set<string>();

    const collectAndTranslateDom = async () => {
      if (cancelled) return;

      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
        null
      );

      const textNodes: Text[] = [];
      let current = walker.nextNode();
      while (current) {
        if (current.nodeType === Node.TEXT_NODE) {
          textNodes.push(current as Text);
        }
        current = walker.nextNode();
      }

      if (language === "en") {
        for (const node of textNodes) {
          const orig = ORIGINAL_TEXT_MAP.get(node);
          if (orig !== undefined && node.nodeValue !== orig) {
            node.nodeValue = orig;
            APPLIED_TEXT_MAP.delete(node);
          }
        }
        return;
      }

      const cachedMap = readTranslationCache(language);
      const pendingNodes = new Map<string, Text[]>();

      for (const node of textNodes) {
        if (shouldSkipElement(node.parentElement)) continue;

        const currentVal = node.nodeValue ?? "";
        const prevApplied = APPLIED_TEXT_MAP.get(node);

        // If React re-rendered fresh English text into this node, refresh original baseline
        let original = ORIGINAL_TEXT_MAP.get(node);
        if (original === undefined || (prevApplied !== undefined && currentVal !== prevApplied)) {
          original = currentVal;
          ORIGINAL_TEXT_MAP.set(node, original);
        }

        const core = original.trim();
        if (!isTranslatableCore(core)) continue;

        const instant = translateExactPhrase(language, core) ?? cachedMap[core];
        if (instant && instant !== core) {
          const nextVal = preserveWhitespace(original, instant);
          if (node.nodeValue !== nextVal) {
            node.nodeValue = nextVal;
          }
          APPLIED_TEXT_MAP.set(node, nextVal);
          continue;
        }

        // Queue unknown English text for server batch translation
        if (!cachedMap[core] && !inflightSet.has(`${language}::${core}`)) {
          const list = pendingNodes.get(core) ?? [];
          list.push(node);
          pendingNodes.set(core, list);
        }
      }

      const keysToTranslate = Array.from(pendingNodes.keys()).slice(0, 75);
      if (keysToTranslate.length === 0) return;

      keysToTranslate.forEach((k) => inflightSet.add(`${language}::${k}`));

      try {
        const res = await fetch("/api/i18n/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            targetLang: language,
            texts: keysToTranslate,
          }),
        });
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as {
          translations?: Record<string, string>;
        };
        const results = json.translations ?? {};
        if (Object.keys(results).length > 0) {
          writeTranslationCache(language, results);
        }

        if (cancelled) return;
        for (const [origCore, nodes] of pendingNodes.entries()) {
          const translatedCore = results[origCore];
          if (!translatedCore || translatedCore === origCore) continue;
          for (const node of nodes) {
            const origFull = ORIGINAL_TEXT_MAP.get(node);
            if (!origFull || origFull.trim() !== origCore) continue;
            const nextVal = preserveWhitespace(origFull, translatedCore);
            if (node.nodeValue !== nextVal) {
              node.nodeValue = nextVal;
            }
            APPLIED_TEXT_MAP.set(node, nextVal);
          }
        }
      } catch {
        // Offline / network quiet fallback: keeps built-in + cached translations intact
      } finally {
        keysToTranslate.forEach((k) => inflightSet.delete(`${language}::${k}`));
      }
    };

    const schedulePass = (delayMs = 100) => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        void collectAndTranslateDom();
      }, delayMs);
    };

    // Initial pass when language changes
    schedulePass(20);

    // Watch dynamic page transitions / tabs / modals
    const observer = new MutationObserver(() => {
      schedulePass(140);
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    return () => {
      cancelled = true;
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      observer.disconnect();
    };
  }, [language]);

  const setLanguage = React.useCallback((next: LanguageCode) => {
    applyLanguageToDom(next);
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    } catch {
      // ignore storage failures
    }
    window.dispatchEvent(new Event(LANGUAGE_EVENT));
  }, []);

  const meta = React.useMemo(() => getLanguageMeta(language), [language]);

  const value = React.useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      t: (key) => getTranslation(language, key),
      translateNav: (label) => translateSidebarLabel(language, label),
      isRtl: Boolean(meta.rtl),
    }),
    [language, setLanguage, meta.rtl]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return React.useContext(LanguageContext);
}

export function T({
  k,
}: {
  k: keyof TranslationCatalog;
}) {
  const { t } = useLanguage();
  return <>{t(k)}</>;
}
