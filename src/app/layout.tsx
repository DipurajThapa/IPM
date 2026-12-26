import type { Metadata } from "next";
import "./globals.css";
import { Roboto } from "next/font/google";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { Assistant } from "@/components/assistant/Assistant";
import { OwnerModal } from "@/components/forms/OwnerCta";
import { ContactBar } from "@/components/layout/ContactBar";
import { JsonLd } from "@/components/ui/JsonLd";
import { business } from "@/lib/seo";

const roboto = Roboto({ subsets: ["latin", "latin-ext"], variable: "--font-body" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: {
    default: "Flats for rent and property management in Joka, Kolkata | Ibhan",
    template: "%s | Ibhan Property Management",
  },
  description:
    "Flats for rent in Joka, Kolkata, and rental property management for local and NRI owners: tenants, rent follow-up, visits and repairs. Book a free visit.",
  icons: {
    icon: "/brand/Ibhan_Brand_Asset_Pack_v1.0/07-web/favicon.ico",
    apple: "/brand/Ibhan_Brand_Asset_Pack_v1.0/07-web/apple-touch-icon.png",
  },
  twitter: { card: "summary_large_image" },
  // No title or description here, so a shared link carries its own page's.
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: "Ibhan Property Management",
    images: ["/brand/Ibhan_Brand_Asset_Pack_v1.0/07-web/og_default_1200x630.png"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={roboto.variable}>
      <body className="min-h-screen flex flex-col bg-white text-ink antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#1C1E30] focus:px-4 focus:py-2 text-sm font-semibold text-[#F7F7FB]"
        >
          Skip to main content
        </a>
        <JsonLd data={business()} />
        <SiteHeader />
        <main id="main-content" className="flex-1">{children}</main>
        <SiteFooter />
        <ContactBar />
        <Assistant />
        <OwnerModal />
      </body>
    </html>
  );
}
