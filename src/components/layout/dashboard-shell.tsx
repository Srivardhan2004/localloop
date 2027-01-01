import Link from "next/link";
import { Store } from "lucide-react";
import { FloatingAiWidget } from "@/components/ai/floating-ai-widget";
import { T } from "@/components/i18n/language-provider";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { Badge } from "@/components/ui/badge";
import { LiveNotificationCenter } from "@/components/notifications/live-notification-center";
import { MobileNavDrawer } from "@/components/layout/mobile-nav-drawer";
import { OnlineStatusBar } from "@/components/pwa/online-status-bar";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { type AppRole, ROLE_LABELS } from "@/lib/auth/roles";

export interface NavItem {
  label: string;
  href: string;
  phaseNote?: string;
}

interface DashboardShellProps {
  role: AppRole;
  userName: string;
  userEmail: string | null;
  title: string;
  subtitle: string;
  portalLabel?: string;
  navItems: NavItem[];
  children: React.ReactNode;
}

export function DashboardShell({
  role,
  userName,
  userEmail,
  title,
  subtitle,
  portalLabel = "LocalLoop Platform",
  navItems,
  children,
}: DashboardShellProps) {
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      {/* Mobile Compact Header + Quick Pills + Slide Drawer */}
      <MobileNavDrawer
        role={role}
        userName={userName}
        userEmail={userEmail}
        portalLabel={portalLabel}
        navItems={navItems}
      />

      {/* Desktop Sidebar (60-30-10 Structural Chrome) */}
      <aside className="no-print hidden w-64 shrink-0 flex-col justify-between border-r border-slate-200 bg-[var(--ll-sidebar)] p-6 backdrop-blur-md transition-colors duration-200 dark:border-purple-500/25 md:flex">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5">
            <div className="ll-logo-badge flex h-9 w-9 items-center justify-center rounded-xl">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <Link
                href="/"
                className="font-bold tracking-tight text-slate-900 dark:text-white"
              >
                LocalLoop
              </Link>
              <p className="text-[11px] text-slate-500 dark:text-[#9e8ec2]">
                {portalLabel}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Badge variant="info">{ROLE_LABELS[role]}</Badge>
            <div>
              <Link
                href="/portal"
                className="inline-block text-xs font-medium text-blue-600 hover:text-orange-600 hover:underline dark:text-yellow-300 dark:hover:text-yellow-200"
              >
                <T k="switchPortal" />
              </Link>
            </div>
          </div>

          <SidebarNav items={navItems} />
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
      </aside>

      {/* Main Content (8-Point Grid) */}
      <div className="min-w-0 flex-1">
        <header className="no-print relative z-30 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-[var(--ll-header)] px-4 py-4 backdrop-blur-md transition-colors duration-200 dark:border-purple-500/25 sm:px-6">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-xl">
              {title}
            </h1>
            <p className="truncate text-xs text-slate-500 dark:text-[#c7b8e8] sm:text-sm">
              {subtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <LiveNotificationCenter role={role} />
            <LanguageSwitcher compact />
            <ThemeSwitcher compact />
            <OnlineStatusBar />
          </div>
        </header>
        <main className="p-4 pb-24 sm:p-6 md:pb-8">{children}</main>
      </div>

      <FloatingAiWidget role={role} />
    </div>
  );
}
