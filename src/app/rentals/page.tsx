import { RenterStory } from "@/components/home/HomeSections";
import { Crumbs } from "@/components/ui/Crumbs";
import type { Metadata } from "next";
import Link from "next/link";
import { X } from "lucide-react";
import { EnquiryForm } from "@/components/forms/EnquiryForm";
import { FURNISHING, ListingCard, availability, rupees } from "@/components/rentals/ListingCard";
import { RentalSearch, type RentalQuery } from "@/components/rentals/RentalSearch";
import { FaqList } from "@/components/ui/FaqList";
import { COMPLEXES, RENTER_MESSAGE, SITE, whatsappLink } from "@/config/site";
import { RENTER_FAQS } from "@/content/faqs";
import { AMENITY_KEYS, amenityNames } from "@/config/amenities";
import { getDb } from "@/db/client";
import { getPublicListings } from "@/lib/rentals";

export const metadata: Metadata = {
  alternates: { canonical: "/rentals" },
  title: "Flats for rent in Joka, Kolkata: 1, 2 and 3 BHK",
  description: "Furnished and semi-furnished flats for rent in Joka, Kolkata, in gated communities, with rent and deposit shown. Book a free visit.",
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

/** One removable chip for each choice made, linking to the same search without it. */
function activeFilters(q: RentalQuery): [string, string][] {
  const f = readFilters(q);
  const without = (key: keyof RentalQuery) => {
    const rest = Object.entries(q).filter(([k, v]) => k !== key && v).flatMap(([k, v]) => [v].flat().map((one) => [k, String(one)]));
    return rest.length ? `/rentals?${new URLSearchParams(rest)}` : "/rentals";
  };
  const chips: [string | undefined, keyof RentalQuery][] = [
    [f.locality, "complex"],
    [f.bhk ? `${f.bhk} BHK` : undefined, "bhk"],
    [f.maxRentPaise ? `Up to ${rupees(f.maxRentPaise)}` : undefined, "maxRentInr"],
    [f.furnishing ? FURNISHING[f.furnishing as keyof typeof FURNISHING] : undefined, "furnishing"],
    [f.freeBy ? `Free by ${availability(f.freeBy)}` : undefined, "freeBy"],
    [f.amenities ? amenityNames(f.amenities).join(", ") : undefined, "has"],
  ];
  return chips.flatMap(([label, key]): [string, string][] => (label ? [[label, without(key)]] : []));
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
      <section id="filters" className="scroll-mt-24 border-b border-line bg-white">
        <div className="mx-auto max-w-[1180px] px-4 py-4 sm:px-6">
          <RentalSearch values={search} full quiet />
        </div>
      </section>

      <section className="bg-linen">
        <div className="mx-auto max-w-[1180px] px-4 py-10 sm:px-6 lg:py-14">
          <Crumbs path="/rentals" className="mb-3" />
          <h1 className="text-2xl font-bold">Flats for rent in Joka, Kolkata</h1>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <p className="text-muted">{count}. Rent and deposit are shown, so you only visit what fits your budget.</p>
            <div className="flex flex-wrap items-center gap-2">
              {activeFilters(search).map(([label, href]) => (
                <Link key={label} href={href} aria-label={`Remove ${label}`} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-ink/30 bg-white px-4 font-semibold">
                  {label} <X className="h-4 w-4" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </div>

          <div className="mt-8">
            {listings.length > 0 ? (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {listings.map((listing) => <ListingCard key={listing.listing_id} listing={listing} />)}
              </div>
            ) : (
              <div className="rounded-2xl bg-white p-6 shadow-card">
                <h2 className="text-xl font-bold">{filtered ? "No flat matches that search" : "No flat is free this week"}</h2>
                <p className="mt-2 text-muted">
                  Ask to be told when one comes in. You can also{" "}
                  <a href={whatsappLink(RENTER_MESSAGE)} className="font-semibold text-pine underline underline-offset-4">send a WhatsApp</a>{" "}
                  or call <a href={SITE.phoneHref} className="font-semibold text-pine underline underline-offset-4">{SITE.phoneDisplay}</a>.
                  {filtered ? <> <Link href="/rentals" className="font-semibold text-pine underline underline-offset-4">See every flat instead.</Link></> : null}
                </p>
              </div>
            )}
          </div>
          <p className="mt-10 text-muted">
            Not seeing it yet? <a href="#tell-us" className="font-semibold text-ink underline underline-offset-4">Tell us what you need</a>
          </p>
        </div>
      </section>

      <RenterStory />

      <section id="tell-us" className="scroll-mt-20 border-t border-line bg-white">
        <div className="mx-auto grid max-w-[1180px] gap-10 px-4 py-16 sm:px-6 lg:gap-16 lg:py-24">
          <div>
            <h2 className="text-2xl font-bold leading-[1.2]">Renting with us</h2>
            <div className="mt-8"><FaqList items={RENTER_FAQS} /></div>
          </div>
          <EnquiryForm
            source="website_tenant"
            intent="tenant_enquiry"
            chosen={search}
            title="Tell us what you need"
            subtitle="Tap your choices and we call you when a matching flat is free. It costs nothing to ask."
            notesLabel="Anything else"
            notesPlaceholder="For a family of three, with a balcony and a parking space"
          />
        </div>
      </section>
    </>
  );
}
