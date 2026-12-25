import type { Metadata } from "next";
import Link from "next/link";
import { EnquiryForm } from "@/components/forms/EnquiryForm";
import { ListingCard } from "@/components/rentals/ListingCard";
import { RentalSearch, type RentalQuery } from "@/components/rentals/RentalSearch";
import { FaqList } from "@/components/ui/FaqList";
import { COMPLEXES, RENTER_MESSAGE, SITE, whatsappLink } from "@/config/site";
import { RENTER_FAQS } from "@/content/faqs";
import { AMENITY_KEYS } from "@/config/amenities";
import { getDb } from "@/db/client";
import { getPublicListings } from "@/lib/rentals";

export const metadata: Metadata = {
  title: "Flats for rent in Joka, Kolkata",
  description: "See flats for rent in Joka with the rent and deposit shown. Visit with someone from Ibhan before you pay anything.",
};

const FURNISHING_VALUES = ["unfurnished", "semi_furnished", "fully_furnished"];

function positiveInt(value: string | undefined): number | undefined {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= 10_000_000 ? n : undefined;
}

/** The address bar is open to anyone, so anything we do not know is left out. */
function readFilters(q: RentalQuery) {
  const maxRent = positiveInt(q.maxRentInr);
  const has = [q.has ?? []].flat();
  const amenities = AMENITY_KEYS.filter((k) => has.includes(k));
  const freeBy = typeof q.freeBy === "string" && /^\d{4}-\d{2}-\d{2}$/.test(q.freeBy) && !Number.isNaN(Date.parse(q.freeBy)) ? q.freeBy : undefined;
  return {
    bhk: positiveInt(q.bhk),
    maxRentPaise: maxRent ? maxRent * 100 : undefined,
    furnishing: FURNISHING_VALUES.includes(q.furnishing ?? "") ? q.furnishing : undefined,
    locality: COMPLEXES.find((c) => c === q.complex),
    amenities: amenities.length ? amenities : undefined,
    freeBy,
  };
}

export default async function RentalsPage({ searchParams }: { searchParams: Promise<RentalQuery> }) {
  const search = await searchParams;
  const filters = readFilters(search);
  const listings = await getPublicListings(await getDb(), { ...filters, sort: search.sort === "rent" ? "rent" : "date" });
  const filtered = Object.values(filters).some((v) => v !== undefined);
  const one = listings.length === 1;
  const count = `${listings.length} ${one ? "flat" : "flats"} ${filtered ? (one ? "matches your search" : "match your search") : "free to rent"}`;

  return (
    <>
      <section className="bg-pine text-white">
        <div className="mx-auto max-w-[1240px] px-4 pb-4 pt-5 sm:px-6 sm:pb-10 sm:pt-12 lg:pt-16">
          <h1 className="text-3xl font-bold leading-[1.08] sm:text-4xl lg:text-6xl">Available rentals in Joka</h1>
          <p className="mt-4 hidden max-w-[56ch] text-lg text-white/80 sm:block">
            Ibhan has been inside every flat on this page. You see the rent and deposit now, and visit before you pay
            anything.
          </p>
          <div className="mt-4 sm:mt-8"><RentalSearch values={search} full /></div>
        </div>
      </section>

      <section className="mx-auto max-w-[1240px] px-4 py-5 sm:px-6 sm:py-12 lg:py-16">
        {listings.length > 0 ? (
          <>
            <div className="mb-4 flex sm:mb-8 flex-wrap items-baseline justify-between gap-3">
              <h2 className="text-2xl font-bold">{count}</h2>
              {filtered ? <Link href="/rentals" className="font-semibold text-pine underline underline-offset-4">Clear the search</Link> : null}
            </div>
            <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {listings.map((listing) => <ListingCard key={listing.listing_id} listing={listing} />)}
            </div>
          </>
        ) : (
          <div className="max-w-[60ch]">
            <h2 className="text-3xl font-bold">{filtered ? "No flat matches that search" : "No flat is free this week"}</h2>
            <p className="mt-3 text-lg text-muted">
              Fill in the form below and we will call you when a flat like that comes to us. You can also{" "}
              <a href={whatsappLink(RENTER_MESSAGE)} className="font-semibold text-pine underline underline-offset-4">send a WhatsApp</a>{" "}
              or call <a href={SITE.phoneHref} className="font-semibold text-pine underline underline-offset-4">{SITE.phoneDisplay}</a>.
              {filtered ? <> <Link href="/rentals" className="font-semibold text-pine underline underline-offset-4">See every flat instead.</Link></> : null}
            </p>
          </div>
        )}
      </section>

      <section id="tell-us" className="scroll-mt-20 bg-leaf">
        <div className="mx-auto grid max-w-[1240px] gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.1fr] lg:gap-20 lg:py-24">
          <div>
            <h2 className="text-4xl font-bold leading-[1.1]">Renting through Ibhan</h2>
            <div className="mt-8"><FaqList items={RENTER_FAQS} /></div>
          </div>
          <EnquiryForm
            source="website_tenant"
            intent="tenant_enquiry"
            title="Tell us what you need"
            subtitle="We call you when a flat like this is free. It costs nothing to ask."
            notesLabel="Anything else"
            notesPlaceholder="For a family of three, with a balcony and a parking space"
          />
        </div>
      </section>
    </>
  );
}
