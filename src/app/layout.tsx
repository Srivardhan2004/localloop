import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  applicationName: "LocalLoop",
  title: "LocalLoop — Local Business Management & Customer Loyalty",
  description:
    "Unified inventory, billing, customer CRM, and digital loyalty platform for local businesses.",
  appleWebApp: {
    capable: true,
    title: "LocalLoop",
    statusBarStyle: "default",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-50 font-sans text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        {children}
      </body>
    </html>
  );
}
