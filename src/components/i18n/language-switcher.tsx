"use client";

import * as React from "react";
import { Check, ChevronDown, Globe, Search } from "lucide-react";
import { useLanguage } from "@/components/i18n/language-provider";
import {
  getLanguageMeta,
  INDIAN_LANGUAGES,
  type LanguageCode,
} from "@/lib/i18n/languages";
import { cn } from "@/lib/utils";

export function LanguageSwitcher({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const { language, setLanguage, t } = useLanguage();
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const containerRef = React.useRef<HTMLDivElement>(null);

  const current = getLanguageMeta(language);

  React.useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    if (open) {
      document.addEventListener("mousedown", handleOutside);
      document.addEventListener("keydown", handleKey);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const query = search.trim().toLowerCase();
  const filtered = INDIAN_LANGUAGES.filter((lang) => {
    if (!query) return true;
    return (
      lang.englishName.toLowerCase().includes(query) ||
      lang.nativeName.toLowerCase().includes(query) ||
      lang.code.toLowerCase().includes(query)
    );
  });

  const popularLanguages = filtered.filter((l) => l.popular);
  const additionalLanguages = filtered.filter((l) => !l.popular);

  function selectLang(code: LanguageCode) {
    setLanguage(code);
    setOpen(false);
    setSearch("");
  }

  return (
    <div ref={containerRef} className={cn("no-print relative", className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="listbox"
        title="Change Language (English, Telugu, Hindi, Tamil, Malayalam & all Indian languages)"
        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3 text-xs font-semibold text-slate-800 shadow-xs transition hover:border-blue-500 dark:border-purple-500/40 dark:bg-[#0d0917]/90 dark:text-slate-100 dark:hover:border-yellow-400 cursor-pointer"
      >
        <Globe className="h-3.5 w-3.5 text-blue-600 dark:text-yellow-400" />
        <span className="max-w-[90px] truncate">
          {compact ? current.shortLabel : current.nativeName}
        </span>
        <ChevronDown
          className={cn(
            "h-3 w-3 text-slate-400 transition-transform",
            open ? "rotate-180" : ""
          )}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Select Language"
          className="fixed right-3 top-14 z-50 w-[min(92vw,310px)] rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-purple-500/40 dark:bg-[#0f0a1b] sm:absolute sm:right-0 sm:top-11"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              {t("chooseLanguage")} (23 Languages)
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-600 dark:text-yellow-300">
              All India
            </span>
          </div>

          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("searchLanguage")}
              className="h-8 w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-2.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-purple-500/35 dark:bg-[#090611] dark:text-white"
            />
          </div>

          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {popularLanguages.length > 0 && (
              <div>
                <p className="mb-1 px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Popular Languages
                </p>
                <div className="grid grid-cols-1 gap-1">
                  {popularLanguages.map((lang) => {
                    const active = lang.code === language;
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => selectLang(lang.code)}
                        className={cn(
                          "flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs transition cursor-pointer",
                          active
                            ? "bg-blue-600 font-bold text-white dark:bg-purple-600 dark:text-yellow-300"
                            : "text-slate-700 hover:bg-blue-50 dark:text-slate-200 dark:hover:bg-purple-500/15"
                        )}
                      >
                        <span>
                          <span className="font-semibold">{lang.nativeName}</span>
                          {lang.nativeName !== lang.englishName && (
                            <span
                              className={cn(
                                "ml-1.5 text-[11px]",
                                active
                                  ? "text-blue-100 dark:text-yellow-100"
                                  : "text-slate-500 dark:text-slate-400"
                              )}
                            >
                              · {lang.englishName}
                            </span>
                          )}
                        </span>
                        {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {additionalLanguages.length > 0 && (
              <div>
                <p className="mb-1 px-1 pt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  More Indian Languages
                </p>
                <div className="grid grid-cols-1 gap-1">
                  {additionalLanguages.map((lang) => {
                    const active = lang.code === language;
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => selectLang(lang.code)}
                        className={cn(
                          "flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs transition cursor-pointer",
                          active
                            ? "bg-blue-600 font-bold text-white dark:bg-purple-600 dark:text-yellow-300"
                            : "text-slate-700 hover:bg-blue-50 dark:text-slate-200 dark:hover:bg-purple-500/15"
                        )}
                      >
                        <span>
                          <span className="font-semibold">{lang.nativeName}</span>
                          <span
                            className={cn(
                              "ml-1.5 text-[11px]",
                              active
                                ? "text-blue-100 dark:text-yellow-100"
                                : "text-slate-500 dark:text-slate-400"
                            )}
                          >
                            · {lang.englishName}
                          </span>
                        </span>
                        {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {filtered.length === 0 && (
              <p className="py-4 text-center text-xs text-slate-500">
                No matching language found.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
