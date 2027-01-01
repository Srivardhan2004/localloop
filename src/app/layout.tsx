import type { Metadata, Viewport } from "next";
import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/500.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "@fontsource/plus-jakarta-sans/800.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/700.css";
import { LanguageProvider } from "@/components/i18n/language-provider";
import { PwaInstallBanner } from "@/components/pwa/pwa-install-banner";
import { ThemeProvider } from "@/components/theme/theme-provider";
import "./globals.css";

export const metadata: Metadata = {
  applicationName: "LocalLoop",
  title: "LocalLoop — Local Business Management & Customer Loyalty",
  description:
    "Unified inventory, billing, customer CRM, and digital loyalty platform for local businesses.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    title: "LocalLoop",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#2563eb",
  width: "device-width",
  initialScale: 1,
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('localloop_theme_v1');var theme=(t==='dark'||t==='light')?t:'light';var d=document.documentElement;d.dataset.theme=theme;d.classList.toggle('dark',theme==='dark');d.classList.toggle('light',theme==='light');d.style.colorScheme=theme;var l=localStorage.getItem('localloop_lang_v1');if(l){d.lang=l;d.dataset.lang=l;}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="light"
      className="light h-full antialiased"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full overflow-x-clip flex flex-col bg-[var(--ll-bg)] font-sans text-[var(--ll-text)] transition-colors duration-200 selection:bg-[var(--ll-accent)] selection:text-[var(--ll-accent-ink)]">
        <ThemeProvider>
          <LanguageProvider>
            {children}
            <PwaInstallBanner />
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
