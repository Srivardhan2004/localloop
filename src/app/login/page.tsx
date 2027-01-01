import Link from "next/link";
import { redirect } from "next/navigation";
import { Store } from "lucide-react";
import { LoginForm } from "@/components/auth/login-form";
import { T } from "@/components/i18n/language-provider";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { getCurrentUserContext } from "@/lib/auth/rbac";

export const instant = false;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reset?: string }>;
}) {
  const user = await getCurrentUserContext();
  if (user) {
    redirect("/portal");
  }

  const params = await searchParams;

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="fixed top-4 right-4 z-30 flex items-center gap-2">
        <LanguageSwitcher compact />
        <ThemeSwitcher />
      </div>
      <div className="mb-6 flex items-center gap-2.5">
        <div className="ll-logo-badge flex h-10 w-10 items-center justify-center rounded-xl">
          <Store className="h-5 w-5" />
        </div>
        <div>
          <Link href="/" className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            LocalLoop
          </Link>
          <p className="text-xs text-slate-500 dark:text-[#9e8ec2]">
            Local Business &amp; Loyalty Platform
          </p>
        </div>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <h1 className="text-xl font-semibold">
            <T k="signInHeading" />
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            <T k="signInSubheading" />
          </p>
        </CardHeader>
        <CardContent>
          <LoginForm
            nextPath={params.next ?? null}
            resetSuccess={params.reset === "1"}
          />
        </CardContent>
      </Card>
    </main>
  );
}
