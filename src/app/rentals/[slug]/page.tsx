import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ListingForms } from "@/components/rentals/ListingForms";
import { ListingView } from "@/components/rentals/ListingView";
import { rupees } from "@/components/rentals/ListingCard";
import { SITE, whatsappLink } from "@/config/site";
import { getDb } from "@/db/client";
import { getPublicListingBySlug } from "@/lib/rentals";

type Props = { params: Promise<{ slug: string }> };

async function loadListing(params: Props["params"]) {
  const { slug } = await params;
  return getPublicListingBySlug(await getDb(), slug);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const listing = await loadListing(params);
  if (!listing) return { title: "Flat no longer available" };
  return {
    title: `${listing.bhk} BHK for rent at ${listing.complex_name}, ${listing.locality}`,
    description: `${rupees(listing.monthly_rent_paise)} a month, deposit ${rupees(listing.security_deposit_paise)}. ${listing.headline}`,
  };
}

export default async function ListingPage({ params }: Props) {
  const listing = await loadListing(params);
  if (!listing) notFound();

  const name = `${listing.bhk} BHK at ${listing.complex_name}`;
  return (
    <ListingView
      listing={listing}
      top={<Link href="/rentals" className="inline-flex min-h-[44px] items-center font-semibold text-pine underline underline-offset-4">All flats for rent</Link>}
      aside={
        <>
          <div className="rounded-t-lg bg-pine p-6 text-white sm:px-8">
            <p className="text-4xl font-bold tracking-tight">
              {rupees(listing.monthly_rent_paise)} <span className="text-lg font-normal text-white/80">a month</span>
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <a href={whatsappLink(`Hello Ibhan, I am interested in the ${name} (${listing.public_slug}).`)} className="flex min-h-[48px] items-center justify-center rounded-md bg-white font-semibold text-ink">WhatsApp</a>
              <a href={SITE.phoneHref} className="flex min-h-[48px] items-center justify-center rounded-md border border-white/50 font-semibold">Call</a>
            </div>
          </div>
          <ListingForms listingId={listing.listing_id} slug={listing.public_slug} monthlyRentPaise={Number(listing.monthly_rent_paise)} />
        </>
      }
    />
  );
}
