"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavItem } from "./dashboard-shell";

export function SidebarNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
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
        className="pointer-events-none absolute right-0 left-0 rounded-lg border border-pink-500/40 bg-gradient-to-r from-[#8e11ba]/40 to-[#e11d74]/30 opacity-0 shadow-sm transition-all duration-300"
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
                ? "text-white"
                : "text-[#dfd2f2] hover:bg-gradient-to-r hover:from-fuchsia-600/20 hover:to-pink-600/15 hover:text-white"
            }`}
          >
            <span>{item.label}</span>
            {item.phaseNote && (
              <span className="text-[10px] font-normal text-[#a992ca]">
                {item.phaseNote}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
