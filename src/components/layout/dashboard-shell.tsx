import Link from "next/link";
import { Store } from "lucide-react";
import { FloatingAiWidget } from "@/components/ai/floating-ai-widget";
import { Badge } from "@/components/ui/badge";
import { SignOutButton } from "@/components/layout/sign-out-button";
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
      {/* Sidebar */}
      <aside className="flex w-full flex-col justify-between border-b border-slate-200 bg-white p-5 md:w-64 md:shrink-0 md:border-r md:border-b-0 dark:border-slate-800 dark:bg-slate-900">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <Link href="/" className="font-bold tracking-tight">
                LocalLoop
              </Link>
              <p className="text-[11px] text-slate-500">{portalLabel}</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Badge variant="info">{ROLE_LABELS[role]}</Badge>
            <div>
              <Link
                href="/portal"
                className="inline-block text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Switch Portal / Role
              </Link>
            </div>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => (
              <Link
                key={`${item.label}-${item.href}`}
                href={item.href}
                className="flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span>{item.label}</span>
                {item.phaseNote && (
                  <span className="text-[10px] font-normal text-slate-400">
                    {item.phaseNote}
                  </span>
                )}
              </Link>
            ))}
          </nav>
        </div>

        <div className="mt-6 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="text-xs">
            <p className="truncate font-semibold text-slate-800 dark:text-slate-100">
              {userName}
            </p>
            {userEmail && (
              <p className="truncate text-slate-500 dark:text-slate-400">
                {userEmail}
              </p>
            )}
          </div>
          <SignOutButton />
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1">
        <header className="border-b border-slate-200 bg-white px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {subtitle}
          </p>
        </header>
        <main className="p-6">{children}</main>
      </div>

      <FloatingAiWidget role={role} />
    </div>
  );
}
