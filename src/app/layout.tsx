import type { Metadata, Viewport } from "next";
import { PwaInstallBanner } from "@/components/pwa/pwa-install-banner";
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
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#e11d74",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#0d0318] font-sans text-[#f8f4ff] selection:bg-pink-600 selection:text-white">
        {children}
        <PwaInstallBanner />
      </body>
    </html>
  );
}
