import Link from "next/link";
import { Store } from "lucide-react";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { T } from "@/components/i18n/language-provider";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { getMsg91Status } from "@/lib/messaging/msg91-helpers";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ verified?: string }>;
}) {
  const params = await searchParams;
  const { smsOtpReady } = getMsg91Status();

  let verifiedEmail: string | null = null;
  if (params.verified === "1") {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user?.email) {
        verifiedEmail = user.email;
      }
    } catch {
      verifiedEmail = null;
    }
  }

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
            Account Recovery via Verified Email / Mobile
          </p>
        </div>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <h1 className="text-xl font-semibold">
            <T k="resetPasswordHeading" />
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            <T k="resetPasswordSubheading" />
          </p>
        </CardHeader>
        <CardContent>
          <ForgotPasswordForm
            smsOtpConfigured={smsOtpReady}
            verifiedLinkEmail={verifiedEmail}
          />
        </CardContent>
      </Card>
    </main>
  );
}
