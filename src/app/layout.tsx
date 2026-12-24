import type { Metadata } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: "Ibhan Property Management | Joka, Kolkata",
  description:
    "Your home, looked after. Every detail, already handled. Residential apartment management and verified rentals in Joka, Kolkata.",
  icons: {
    icon: "/brand/Ibhan_Brand_Asset_Pack_v1.0/07-web/favicon.ico",
    apple: "/brand/Ibhan_Brand_Asset_Pack_v1.0/07-web/apple-touch-icon.png",
  },
  openGraph: {
    title: "Ibhan Property Management | Joka, Kolkata",
    description:
      "One named contact, a monthly statement with photos, and repairs closed within days.",
    images: ["/brand/Ibhan_Brand_Asset_Pack_v1.0/07-web/og_default_1200x630.png"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body className="min-h-screen flex flex-col bg-[#F5F3EE] text-[#1E211D] antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#262924] focus:px-4 focus:py-2 text-sm font-semibold text-[#F5F3EE]"
        >
          Skip to main content
        </a>
        <SiteHeader />
        <main id="main-content" className="flex-1">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
