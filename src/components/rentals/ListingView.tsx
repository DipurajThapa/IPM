import type { ReactNode } from "react";
import { BadgeCheck, BedDouble, CalendarDays, Ruler, Sofa } from "lucide-react";
import { WRAP } from "@/components/kit/site";
import { FURNISHING, PhotoPlaceholder, availability, rupees } from "@/components/rentals/ListingCard";
import { IconTile } from "@/components/ui/Section";
import { amenityNames } from "@/config/amenities";
import type { PublicListing } from "@/lib/rentals";

/** Widths on wide screens, so that one, two or three photos leave no gap. */
function span(index: number, total: number): string {
  if (total === 1) return "lg:col-span-4 lg:row-span-2";
  if (index === 0 || total === 2) return "lg:col-span-2 lg:row-span-2";
  return total === 3 ? "lg:col-span-2" : "";
}

/** A swipe row on phones. On wide screens the first photo is large and the rest sit beside and below it. */
function Photos({ ids, name }: { ids: string[]; name: string }) {
  if (ids.length === 0) return <PhotoPlaceholder className="mt-3 aspect-[16/7] min-h-[220px] w-full rounded-xl" />;
  return (
    <div className="mt-3 flex snap-x snap-mandatory gap-2 overflow-x-auto rounded-xl lg:grid lg:auto-rows-[220px] lg:grid-cols-4 lg:overflow-visible" tabIndex={0} role="group" aria-label={`Photos of ${name}`}>
      {ids.map((id, i) => (
        // eslint-disable-next-line @next/next/no-img-element -- served by our own document store, already resized on upload
        <img key={id} src={`/api/v1/documents/${id}`} alt={`${name}, photo ${i + 1} of ${ids.length}`} loading={i < 3 ? "eager" : "lazy"}
          className={`aspect-[4/3] w-[88%] shrink-0 snap-start rounded-xl bg-leaf object-cover sm:w-[62%] lg:aspect-auto lg:h-full lg:min-h-0 lg:w-full ${span(i, ids.length)}`} />
      ))}
    </div>
  );
}

const Panel = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="card mt-6 p-6 sm:p-7">
    <h2 className="text-lg font-medium">{title}</h2>
    {children}
  </section>
);

/** One flat's page. The public page and the staff preview both use it, so staff see exactly what renters will see. */
export function ListingView({ listing, top, aside, below }: { listing: PublicListing; top: ReactNode; aside: ReactNode; below?: ReactNode }) {
  const name = `${listing.bhk} BHK at ${listing.complex_name}`;
  const amenities = amenityNames(listing.amenities);
  const facts = [
    [BedDouble, "Size", `${listing.bhk} BHK`],
    [Ruler, "Carpet area", listing.carpet_area_sqft ? `${listing.carpet_area_sqft} sq ft` : "Ask us"],
    [Sofa, "Furnishing", FURNISHING[listing.furnishing]],
    [CalendarDays, "Free from", availability(listing.available_from)],
  ] as const;

  return (
    <div className="bg-linen">
      <div className={`${WRAP} pb-20 pt-4`}>
        {top}
        <Photos ids={listing.photo_ids} name={name} />

        <div className="mt-8 grid items-start gap-6 lg:grid-cols-2">
          <div>
            <div className="card p-6 sm:p-7">
              <p className="font-figure text-2xl font-semibold">
                {rupees(listing.monthly_rent_paise)} <span className="font-sans text-sm font-normal text-muted">a month, deposit {rupees(listing.security_deposit_paise)}</span>
              </p>
              <h1 className="mt-3 text-2xl font-medium leading-[1.3] sm:text-3xl">{listing.headline}</h1>
              <p className="mt-3 flex items-start gap-2 text-muted"><BadgeCheck className="mt-1 h-4 w-4 shrink-0 text-roof" aria-hidden="true" />{name}, {listing.locality}, {listing.city}. Visited by Ibhan.</p>
            </div>
            <dl className="mt-6 grid grid-cols-2 gap-4">
              {facts.map(([Icon, label, value]) => (
                <div key={label} className="card flex flex-col items-center p-5 text-center">
                  <IconTile icon={Icon} />
                  <dt className="mt-3 text-sm text-muted">{label}</dt>
                  <dd className="mt-1 font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            <Panel title="About this flat"><p className="mt-3 whitespace-pre-line leading-relaxed">{listing.description}</p></Panel>
            {amenities.length > 0 ? (
              <Panel title="What it has">
                <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3">{amenities.map((item) => <li key={item}>{item}</li>)}</ul>
              </Panel>
            ) : null}
            <p className="mt-6 text-center text-sm text-muted">Rent and deposit go straight to the owner by bank transfer. Ask us about society charges and anything else before you sign.</p>
          </div>

          <aside className="lg:sticky lg:top-[112px]">{aside}</aside>
        </div>
        {below}
      </div>
    </div>
  );
}
