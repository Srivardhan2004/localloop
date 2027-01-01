"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/components/i18n/language-provider";
import type { NavItem } from "./dashboard-shell";

export function SidebarNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const { translateNav } = useLanguage();
  const navRef = React.useRef<HTMLElement>(null);
  const pillRef = React.useRef<HTMLSpanElement>(null);
  const linkRefs = React.useRef<Record<string, HTMLAnchorElement | null>>({});

  const activeHref = React.useMemo(() => {
    for (const item of items) {
      const isRoot =
        item.href === "/admin" ||
        item.href === "/vendor" ||
        item.href === "/employee" ||
        item.href === "/customer";
      const isActive = isRoot
        ? pathname === item.href
        : pathname === item.href || pathname.startsWith(`${item.href}/`);
      if (isActive) return item.href;
    }
    return null;
  }, [items, pathname]);

  React.useLayoutEffect(() => {
    const pillEl = pillRef.current;
    if (!pillEl) return;
    const linkEl = activeHref ? linkRefs.current[activeHref] : null;
    if (!linkEl) {
      pillEl.style.opacity = "0";
      return;
    }
    pillEl.style.top = `${linkEl.offsetTop}px`;
    pillEl.style.height = `${linkEl.offsetHeight}px`;
    pillEl.style.opacity = "1";
  }, [activeHref]);

  return (
    <nav ref={navRef} className="relative space-y-1">
      <span
        ref={pillRef}
        aria-hidden="true"
        className="pointer-events-none absolute right-0 left-0 rounded-lg border border-blue-600/20 bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] opacity-0 shadow-md shadow-blue-600/20 transition-all duration-300 dark:border-yellow-400/40 dark:from-[#7c3aed] dark:to-[#9333ea] dark:shadow-purple-700/35"
        style={{
          transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      />
      {items.map((item) => {
        const isActive = item.href === activeHref;

        return (
          <Link
            key={`${item.label}-${item.href}`}
            ref={(el) => {
              linkRefs.current[item.href] = el;
            }}
            href={item.href}
            prefetch={true}
            className={`relative z-10 flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-200 ${
              isActive
                ? "text-white dark:text-yellow-300"
                : "text-slate-600 hover:bg-blue-50 hover:text-blue-700 dark:text-[#d8ceeb] dark:hover:bg-purple-500/15 dark:hover:text-yellow-200"
            }`}
          >
            <span>{translateNav(item.label)}</span>
            {item.phaseNote && (
              <span
                className={`text-[10px] font-normal ${
                  isActive
                    ? "text-orange-200 dark:text-yellow-200/80"
                    : "text-slate-400 dark:text-[#9e8ec2]"
                }`}
              >
                {item.phaseNote}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
