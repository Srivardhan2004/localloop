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
    statusBarStyle: "black-translucent",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#0d0318] font-sans text-[#f8f4ff] selection:bg-pink-600 selection:text-white">
        {children}
      </body>
    </html>
  );
}
