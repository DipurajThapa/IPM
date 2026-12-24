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
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
