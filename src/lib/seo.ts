import { COMPLEXES, SITE, siteUrl } from "@/config/site";
import type { Faq } from "@/content/faqs";

/** schema.org descriptions of what is already written on the page. Nothing here may say more than the page does. */
const SOCIAL = ["https://www.facebook.com/ibhanpropertymanagement", "https://www.instagram.com/ibhanproperty/", "https://www.linkedin.com/company/ibhan-property-management"];

export const business = () => ({
  "@context": "https://schema.org",
  "@type": "RealEstateAgent",
  "@id": `${siteUrl()}/#business`,
  name: "Ibhan Property Management",
  description: "Rental and property management for flats in the apartments and gated communities of Joka, Kolkata.",
  url: siteUrl(),
  logo: `${siteUrl()}/brand/Ibhan_Brand_Asset_Pack_v1.0/07-web/icon_512.png`,
  telephone: SITE.phoneDisplay,
  email: SITE.email,
  address: { "@type": "PostalAddress", streetAddress: "Godrej Se7en, Joka", addressLocality: "Kolkata", postalCode: "700104", addressRegion: "West Bengal", addressCountry: "IN" },
  openingHoursSpecification: { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], opens: "09:30", closes: "18:30" },
  areaServed: [...COMPLEXES, "Joka, Kolkata"],
  sameAs: SOCIAL,
});

export const faqPage = (items: Faq[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
});

export const service = (name: string, description: string, path: string) => ({
  "@context": "https://schema.org", "@type": "Service", name, description, url: `${siteUrl()}${path}`,
  provider: { "@id": `${siteUrl()}/#business` }, areaServed: "Joka, Kolkata",
});
