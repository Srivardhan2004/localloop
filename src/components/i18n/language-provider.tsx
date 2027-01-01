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

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const language = React.useSyncExternalStore<LanguageCode>(
    subscribeLanguage,
    readStoredLanguage,
    () => "en"
  );

  React.useEffect(() => {
    applyLanguageToDom(language);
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
