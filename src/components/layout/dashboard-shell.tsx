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
      <aside className="flex w-full flex-col justify-between border-b border-pink-500/20 bg-[#140526]/95 p-5 backdrop-blur-md md:w-64 md:shrink-0 md:border-r md:border-b-0">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#8e11ba] via-[#e11d74] to-[#ff5447] text-white shadow-md shadow-pink-600/30">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <Link href="/" className="font-bold tracking-tight text-white">
                LocalLoop
              </Link>
              <p className="text-[11px] text-[#b198d4]">{portalLabel}</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Badge variant="info">{ROLE_LABELS[role]}</Badge>
            <div>
              <Link
                href="/portal"
                className="inline-block text-xs font-medium text-[#ff5ca8] hover:text-[#ff85bf] hover:underline"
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
                className="flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-[#dfd2f2] transition hover:bg-gradient-to-r hover:from-fuchsia-600/20 hover:to-pink-600/15 hover:text-white"
              >
                <span>{item.label}</span>
                {item.phaseNote && (
                  <span className="text-[10px] font-normal text-[#a992ca]">
                    {item.phaseNote}
                  </span>
                )}
              </Link>
            ))}
          </nav>
        </div>

        <div className="mt-6 space-y-3 border-t border-pink-500/20 pt-4">
          <div className="text-xs">
            <p className="truncate font-semibold text-white">{userName}</p>
            {userEmail && (
              <p className="truncate text-[#b198d4]">{userEmail}</p>
            )}
          </div>
          <SignOutButton />
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1">
        <header className="border-b border-pink-500/20 bg-[#140526]/80 px-6 py-4 backdrop-blur-md">
          <h1 className="text-xl font-semibold tracking-tight text-white">
            {title}
          </h1>
          <p className="text-sm text-[#c9b8df]">{subtitle}</p>
        </header>
        <main className="p-6">{children}</main>
      </div>

      <FloatingAiWidget role={role} />
    </div>
  );
}
