"use client";

import * as React from "react";

export type LocalLoopTheme = "light" | "dark";

const STORAGE_KEY = "localloop_theme_v1";
const THEME_EVENT = "localloop-theme-change";

interface ThemeContextValue {
  theme: LocalLoopTheme;
  setTheme: (next: LocalLoopTheme) => void;
  toggleTheme: () => void;
}

const ThemeContext = React.createContext<ThemeContextValue>({
  theme: "light",
  setTheme: () => {},
  toggleTheme: () => {},
});

function readStoredTheme(): LocalLoopTheme {
  if (typeof window === "undefined") return "light";
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === "dark" || saved === "light" ? saved : "light";
  } catch {
    return "light";
  }
}

function applyThemeToDom(next: LocalLoopTheme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = next;
  root.classList.toggle("dark", next === "dark");
  root.classList.toggle("light", next === "light");
  root.style.colorScheme = next;

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", next === "dark" ? "#050508" : "#2563eb");
  }
}

function subscribeTheme(callback: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (!e.key || e.key === STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(THEME_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(THEME_EVENT, callback);
  };
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = React.useSyncExternalStore<LocalLoopTheme>(
    subscribeTheme,
    readStoredTheme,
    () => "light"
  );

  React.useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  const setTheme = React.useCallback((next: LocalLoopTheme) => {
    applyThemeToDom(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage failures in private browsing
    }
    window.dispatchEvent(new Event(THEME_EVENT));
  }, []);

  const toggleTheme = React.useCallback(() => {
    const current = readStoredTheme();
    const next: LocalLoopTheme = current === "light" ? "dark" : "light";
    setTheme(next);
  }, [setTheme]);

  const value = React.useMemo(
    () => ({ theme, setTheme, toggleTheme }),
    [theme, setTheme, toggleTheme]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useLocalLoopTheme() {
  return React.useContext(ThemeContext);
}
