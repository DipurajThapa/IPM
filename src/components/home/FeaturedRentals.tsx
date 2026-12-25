import Link from "next/link";
import { getDb } from "@/db/client";
import { getPublicListings } from "@/lib/rentals";
import { ListingCard } from "@/components/rentals/ListingCard";
import { RENTER_MESSAGE, whatsappLink } from "@/config/site";

export async function FeaturedRentals() {
  const listings = (await getPublicListings(await getDb())).slice(0, 3);

  if (listings.length === 0) {
    return (
      <div className="rounded-2xl bg-white p-7 shadow-card sm:p-10">
        <h3 className="text-2xl font-bold">No flat is free this week</h3>
        <p className="mt-2 max-w-[60ch] text-muted">
          Tell us the size, budget and move-in date you want. We will call you when a flat like that comes to us.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/rentals#tell-us" className="inline-flex min-h-[48px] items-center rounded-full bg-pine px-5 font-semibold text-white">
            Tell us what you need
          </Link>
          <a href={whatsappLink(RENTER_MESSAGE)} className="inline-flex min-h-[48px] items-center rounded-full border border-ink/30 px-5 font-semibold">
            WhatsApp us
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
      {listings.map((listing) => <ListingCard key={listing.listing_id} listing={listing} />)}
    </div>
  );
}
