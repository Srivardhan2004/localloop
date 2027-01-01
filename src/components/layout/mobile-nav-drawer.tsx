"use client";

import * as React from "react";
import Link from "next/link";
import { Menu, Store, X } from "lucide-react";
import { useLanguage } from "@/components/i18n/language-provider";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { Badge } from "@/components/ui/badge";
import type { NavItem } from "@/components/layout/dashboard-shell";
import { type AppRole, ROLE_LABELS } from "@/lib/auth/roles";

export function MobileNavDrawer({
  role,
  userName,
  userEmail,
  portalLabel,
  navItems,
}: {
  role: AppRole;
  userName: string;
  userEmail: string | null;
  portalLabel: string;
  navItems: NavItem[];
}) {
  const [open, setOpen] = React.useState(false);
  const { t, translateNav } = useLanguage();

  return (
    <div className="no-print md:hidden">
      {/* Compact Sticky Mobile Top Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-[var(--ll-sidebar)] px-4 py-3 backdrop-blur-md dark:border-purple-500/25">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open navigation menu"
            className="ll-btn-motion flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xs dark:border-purple-500/35 dark:bg-[#100b1a] dark:text-white cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <Link
              href="/"
              className="block truncate text-sm font-extrabold tracking-tight text-slate-900 dark:text-white"
            >
              LocalLoop
            </Link>
            <p className="truncate text-[11px] text-slate-500 dark:text-[#9e8ec2]">
              {portalLabel}
            </p>
          </div>
        </div>

        <Badge variant="info" className="shrink-0 text-[10px]">
          {ROLE_LABELS[role]}
        </Badge>
      </div>

      {/* Quick Horizontal Scroll Bar for instant 1-tap section switching on phones */}
      <div className="flex gap-2 overflow-x-auto border-b border-slate-200 bg-[var(--ll-bg-subtle)] px-4 py-2 dark:border-purple-500/20">
        {navItems.slice(0, 6).map((item) => (
          <Link
            key={`mob-pill-${item.href}`}
            href={item.href}
            className="ll-tactile shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-500 hover:text-blue-600 dark:border-purple-500/30 dark:bg-[#100b1a] dark:text-slate-200"
          >
            {translateNav(item.label)}
          </Link>
        ))}
      </div>

      {/* Slide-Over Full Navigation Drawer */}
      {open && (
        <div className="fixed inset-0 z-[9990] flex md:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setOpen(false)}
          />
          <div className="relative z-10 flex h-full w-[min(85vw,320px)] flex-col justify-between overflow-y-auto border-r border-slate-200 bg-[var(--ll-sidebar)] p-5 shadow-2xl dark:border-purple-500/35">
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="ll-logo-badge flex h-9 w-9 items-center justify-center rounded-xl">
                    <Store className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="block font-bold text-slate-900 dark:text-white">
                      LocalLoop
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-[#9e8ec2]">
                      {portalLabel}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close navigation menu"
                  className="ll-btn-motion flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 dark:border-purple-500/35 dark:text-slate-300 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-1">
                <Badge variant="info">{ROLE_LABELS[role]}</Badge>
                <div>
                  <Link
                    href="/portal"
                    onClick={() => setOpen(false)}
                    className="inline-block text-xs font-semibold text-blue-600 hover:underline dark:text-yellow-300"
                  >
                    {t("switchPortal")}
                  </Link>
                </div>
              </div>

              <div onClick={() => setOpen(false)}>
                <SidebarNav items={navItems} />
              </div>
            </div>

            <div className="mt-6 space-y-3 border-t border-slate-200 pt-4 dark:border-purple-500/25">
              <div className="text-xs">
                <p className="truncate font-semibold text-slate-900 dark:text-white">
                  {userName}
                </p>
                {userEmail && (
                  <p className="truncate text-slate-500 dark:text-[#9e8ec2]">
                    {userEmail}
                  </p>
                )}
              </div>
              <SignOutButton />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
