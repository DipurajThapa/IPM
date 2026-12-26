import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ListingForms } from "@/components/rentals/ListingForms";
import { ListingView } from "@/components/rentals/ListingView";
import { ListingCard, flatWhatsApp, rupees } from "@/components/rentals/ListingCard";
import { Crumbs } from "@/components/ui/Crumbs";
import { JsonLd } from "@/components/ui/JsonLd";
import { Windows } from "@/components/ui/Section";
import { SITE, siteUrl } from "@/config/site";
import { getDb } from "@/db/client";
import { getPublicListingBySlug, getPublicListings } from "@/lib/rentals";

type Props = { params: Promise<{ slug: string }> };

async function loadListing(params: Props["params"]) {
  const { slug } = await params;
  return getPublicListingBySlug(await getDb(), slug);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const listing = await loadListing(params);
  if (!listing) return { title: "Flat no longer available" };
  return {
    alternates: { canonical: `/rentals/${listing.public_slug}` },
    title: `${listing.bhk} BHK for rent at ${listing.complex_name}, ${listing.locality}`,
    description: `${rupees(listing.monthly_rent_paise)} a month, deposit ${rupees(listing.security_deposit_paise)}. ${listing.headline}`,
  };
}

export default async function ListingPage({ params }: Props) {
  const listing = await loadListing(params);
  if (!listing) notFound();

  // Same size first, then whatever else is free.
  const others = (await getPublicListings(await getDb()))
    .filter((l) => l.listing_id !== listing.listing_id)
    .sort((a, b) => Math.abs(a.bhk - listing.bhk) - Math.abs(b.bhk - listing.bhk))
    .slice(0, 3);
  const offer = {
    "@context": "https://schema.org", "@type": "Offer", url: `${siteUrl()}/rentals/${listing.public_slug}`,
    businessFunction: "http://purl.org/goodrelations/v1#LeaseOut", price: Number(listing.monthly_rent_paise) / 100, priceCurrency: "INR",
    offeredBy: { "@id": `${siteUrl()}/#business` },
    itemOffered: {
      "@type": "Apartment", name: `${listing.bhk} BHK at ${listing.complex_name}`, description: listing.description, numberOfBedrooms: listing.bhk,
      ...(listing.carpet_area_sqft ? { floorSize: { "@type": "QuantitativeValue", value: listing.carpet_area_sqft, unitCode: "FTK" } } : {}),
      address: { "@type": "PostalAddress", addressLocality: listing.locality, addressRegion: listing.city, addressCountry: "IN" },
    },
  };
  return (
    <>
    <JsonLd data={offer} />
    <ListingView
      listing={listing}
      top={<Crumbs path="/rentals" leaf={[`/rentals/${listing.public_slug}`, `${listing.bhk} BHK at ${listing.complex_name}`]} className="py-1.5" />}
      aside={
        <div className="overflow-hidden card">
          <ListingForms listingId={listing.listing_id} slug={listing.public_slug} monthlyRentPaise={Number(listing.monthly_rent_paise)} />
          <p className="border-t border-line px-6 py-5 text-sm text-muted">
            Or <a href={flatWhatsApp(listing)} className="font-semibold text-ink underline underline-offset-4">ask on WhatsApp</a>{" "}
            or <a href={SITE.phoneHref} className="font-semibold text-ink underline underline-offset-4">call us</a>.
          </p>
        </div>
      }
      below={
        others.length > 0 ? (
          <section className="mt-20">
            <header className="mb-10 text-center"><Windows /><h2 className="text-3xl font-medium">Flats like this</h2></header>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {others.map((other) => <ListingCard key={other.listing_id} listing={other} />)}
            </div>
          </section>
        ) : null
      }
    />
    </>
  );
}
