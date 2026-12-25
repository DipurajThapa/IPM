import type { ReactNode } from "react";
import { FURNISHING, PhotoPlaceholder, availability, rupees } from "@/components/rentals/ListingCard";
import { amenityNames } from "@/config/amenities";
import type { PublicListing } from "@/lib/rentals";

/** Widths on wide screens, so that one, two or three photos leave no gap. */
function span(index: number, total: number): string {
  if (total === 1) return "lg:col-span-4 lg:row-span-2";
  if (index === 0 || total === 2) return "lg:col-span-2 lg:row-span-2";
  return total === 3 ? "lg:col-span-2" : "";
}

/** One flat's page. The public page and the staff preview both use it, so staff see exactly what renters will see. */
export function ListingView({ listing, top, aside, below }: { listing: PublicListing; top: ReactNode; aside: ReactNode; below?: ReactNode }) {
  const name = `${listing.bhk} BHK at ${listing.complex_name}`;
  const amenities = amenityNames(listing.amenities);
  const facts = [
    ["Size", `${listing.bhk} BHK`],
    ["Carpet area", listing.carpet_area_sqft ? `${listing.carpet_area_sqft} sq ft` : "Ask us"],
    ["Furnishing", FURNISHING[listing.furnishing]],
    ["Free from", availability(listing.available_from)],
  ];

  return (
    <div className="bg-linen">
      <div className="mx-auto max-w-[1240px] px-4 pb-20 pt-4 sm:px-6">
        {top}

        {listing.photo_ids.length > 0 ? (
          // A swipe row on phones. On wide screens the first photo is large and the rest sit beside and below it.
          <div className="mt-3 flex snap-x snap-mandatory gap-2 overflow-x-auto rounded-2xl lg:grid lg:auto-rows-[220px] lg:grid-cols-4 lg:overflow-visible" tabIndex={0} role="group" aria-label={`Photos of ${name}`}>
            {listing.photo_ids.map((id, i) => (
              // eslint-disable-next-line @next/next/no-img-element -- served by our own document store, already resized on upload
              <img
                key={id}
                src={`/api/v1/documents/${id}`}
                alt={`${name}, photo ${i + 1} of ${listing.photo_ids.length}`}
                loading={i < 3 ? "eager" : "lazy"}
                className={`aspect-[4/3] w-[88%] shrink-0 snap-start rounded-2xl bg-leaf object-cover sm:w-[62%] lg:aspect-auto lg:h-full lg:min-h-0 lg:w-full lg:rounded-xl ${span(i, listing.photo_ids.length)}`}
              />
            ))}
          </div>
        ) : (
          <PhotoPlaceholder className="mt-3 aspect-[16/7] min-h-[220px] w-full rounded-2xl" />
        )}

        <div className="mt-12 grid items-start gap-16 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div>
            <p className="font-figure text-2xl font-semibold">
              {rupees(listing.monthly_rent_paise)} <span className="font-sans text-sm font-normal text-muted">a month, deposit {rupees(listing.security_deposit_paise)}</span>
            </p>
            <h1 className="mt-3 text-2xl font-semibold leading-[1.3] sm:text-3xl">{listing.headline}</h1>
            <p className="mt-2 text-muted">{name}, {listing.locality}, {listing.city}. Visited by Ibhan.</p>
            <dl className="mt-10 grid grid-cols-2 gap-6 border-y border-line py-6 sm:grid-cols-4">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="mt-1 font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            <h2 className="mt-12 text-xl font-semibold">About this flat</h2>
            <p className="mt-3 max-w-[68ch] whitespace-pre-line leading-relaxed">{listing.description}</p>
            {amenities.length > 0 ? (
              <>
                <h2 className="mt-12 text-xl font-semibold">What it has</h2>
                <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
                  {amenities.map((item) => <li key={item}>{item}</li>)}
                </ul>
              </>
            ) : null}
            <p className="mt-12 max-w-[60ch] text-sm text-muted">
              Rent and deposit go straight to the owner by bank transfer. Ask us about society charges and anything else before you sign.
            </p>
          </div>

          <aside className="lg:sticky lg:top-[112px]">{aside}</aside>
        </div>
        {below}
      </div>
    </div>
  );
}
