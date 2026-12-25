import type { ReactNode } from "react";
import { FURNISHING, PhotoPlaceholder, availability, rupees } from "@/components/rentals/ListingCard";
import { amenityNames } from "@/config/amenities";
import type { PublicListing } from "@/lib/rentals";

/** One flat's page. The public page and the staff preview both use it, so staff see exactly what renters will see. */
export function ListingView({ listing, top, aside }: { listing: PublicListing; top: ReactNode; aside: ReactNode }) {
  const name = `${listing.bhk} BHK at ${listing.complex_name}`;
  const amenities = amenityNames(listing.amenities);
  const facts = [
    ["Size", `${listing.bhk} BHK`],
    ["Carpet area", listing.carpet_area_sqft ? `${listing.carpet_area_sqft} sq ft` : "Ask us"],
    ["Furnishing", FURNISHING[listing.furnishing]],
    ["Free from", availability(listing.available_from)],
  ];

  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-20 pt-6 sm:px-6">
      {top}

      {listing.photo_ids.length > 0 ? (
        <div className="mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-3" tabIndex={0} role="group" aria-label={`Photos of ${name}`}>
          {listing.photo_ids.map((id, i) => (
            // eslint-disable-next-line @next/next/no-img-element -- served by our own document store, already resized on upload
            <img
              key={id}
              src={`/api/v1/documents/${id}`}
              alt={`${name}, photo ${i + 1} of ${listing.photo_ids.length}`}
              loading={i < 2 ? "eager" : "lazy"}
              className="aspect-[3/2] w-[88%] shrink-0 snap-start rounded-lg bg-leaf object-cover sm:w-[62%]"
            />
          ))}
        </div>
      ) : (
        <PhotoPlaceholder className="mt-3 aspect-[16/7] min-h-[220px] w-full rounded-lg" />
      )}

      <div className="mt-8 grid items-start gap-10 lg:grid-cols-[1.4fr_1fr] lg:gap-16">
        <div>
          <p className="mb-2 text-3xl font-bold lg:hidden">{rupees(listing.monthly_rent_paise)} <span className="text-base font-normal text-muted">a month</span></p>
          <h1 className="text-4xl font-bold leading-[1.1] lg:text-5xl">{listing.headline}</h1>
          <p className="mt-3 text-lg text-muted">{listing.complex_name}, {listing.locality}, {listing.city}</p>
          <dl className="mt-8 grid grid-cols-2 border-y border-line sm:grid-cols-4 sm:divide-x sm:divide-line">
            {facts.map(([label, value]) => (
              <div key={label} className="py-5 sm:px-5 sm:first:pl-0">
                <dt className="text-[15px] text-muted">{label}</dt>
                <dd className="mt-1 text-lg font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <h2 className="mt-10 text-2xl font-bold">About this flat</h2>
          <p className="mt-3 max-w-[68ch] whitespace-pre-line text-lg">{listing.description}</p>
          {amenities.length > 0 ? (
            <>
              <h2 className="mt-10 text-2xl font-bold">What it has</h2>
              <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-lg sm:grid-cols-3">
                {amenities.map((name) => <li key={name}>{name}</li>)}
              </ul>
            </>
          ) : null}
          <h2 className="mt-10 text-2xl font-bold">What you pay</h2>
          <dl className="mt-3 max-w-[480px] text-lg">
            <div className="flex justify-between border-b border-line py-3"><dt>Rent each month</dt><dd className="font-semibold">{rupees(listing.monthly_rent_paise)}</dd></div>
            <div className="flex justify-between border-b border-line py-3"><dt>Deposit</dt><dd className="font-semibold">{rupees(listing.security_deposit_paise)}</dd></div>
          </dl>
          <p className="mt-4 max-w-[60ch] text-muted">
            Both go straight to the owner by bank transfer. Ask us about society charges and anything else before you sign.
          </p>
        </div>

        <aside className="lg:sticky lg:top-[112px]">
          {aside}
        </aside>
      </div>
    </div>
  );
}
