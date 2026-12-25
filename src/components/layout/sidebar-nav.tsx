"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavItem } from "./dashboard-shell";

export function SidebarNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();

  return (
    <nav className="space-y-1">
      {items.map((item) => {
        const isRoot =
          item.href === "/admin" ||
          item.href === "/vendor" ||
          item.href === "/employee" ||
          item.href === "/customer";
        const isActive = isRoot
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={`${item.label}-${item.href}`}
            href={item.href}
            prefetch={true}
            className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition ${
              isActive
                ? "border border-pink-500/40 bg-gradient-to-r from-[#8e11ba]/40 to-[#e11d74]/30 text-white shadow-sm"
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
