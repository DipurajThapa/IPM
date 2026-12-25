import Link from "next/link";
import { whatsappLink } from "@/config/site";
import type { PublicListing } from "@/lib/rentals";

export const FURNISHING: Record<PublicListing["furnishing"], string> = {
  unfurnished: "Unfurnished",
  semi_furnished: "Semi-furnished",
  fully_furnished: "Fully furnished",
};

export function rupees(paise: string | number): string {
  return `₹${(Number(paise) / 100).toLocaleString("en-IN")}`;
}

/** "Now" for flats already free, otherwise the date they become free. */
export function availability(date: string): string {
  const free = new Date(`${date}T00:00:00+05:30`);
  if (free.getTime() <= Date.now()) return "Now";
  return free.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

export function PhotoPlaceholder({ className = "" }: { className?: string }) {
  return (
    <div className={`flex flex-col items-center justify-center bg-leaf text-roof ${className}`}>
      <svg viewBox="0 0 60 48" className="h-12 w-auto" aria-hidden="true">
        <path d="M2 24 30 3l28 21v7L30 10 2 31z" fill="#536B58" />
        <path d="M22 26h7v7h-7zM31 26h7v7h-7zM22 35h7v7h-7zM31 35h7v7h-7z" fill="#D4943A" />
      </svg>
      <p className="mt-3 text-sm font-medium">Photos coming. Ask us for them on WhatsApp.</p>
    </div>
  );
}

export const flatWhatsApp = (listing: PublicListing) =>
  whatsappLink(`Hello Ibhan, I am interested in the ${listing.bhk} BHK at ${listing.complex_name} (${listing.public_slug}).`);


/** `row` puts the photo beside the words on wide screens, for the search results. */
export function ListingCard({ listing, row = false }: { listing: PublicListing; row?: boolean }) {
  const [cover] = listing.photo_ids;
  const name = `${listing.bhk} BHK at ${listing.complex_name}`;
  const href = `/rentals/${listing.public_slug}`;
  const photo = row ? "aspect-[4/3] w-full object-cover sm:absolute sm:inset-0 sm:h-full" : "aspect-[4/3] w-full object-cover";
  return (
    <article className={`group relative overflow-hidden rounded-2xl bg-white shadow-card ${row ? "sm:grid sm:grid-cols-[minmax(0,300px)_1fr]" : "flex flex-col"}`}>
      <div className={`relative ${row ? "sm:min-h-[220px]" : ""}`}>
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- served by our own document store, already resized on upload
          <img src={`/api/v1/documents/${cover}`} alt={`${listing.bhk} BHK flat at ${listing.complex_name}`} loading="lazy" className={photo} />
        ) : (
          <PhotoPlaceholder className={photo} />
        )}
        {listing.photo_ids.length > 1 ? <span className="absolute bottom-2.5 right-2.5 rounded-md bg-ink/75 px-2 py-0.5 text-xs text-white">{listing.photo_ids.length} photos</span> : null}
      </div>
      <div className="flex grow flex-col justify-center gap-3 p-5 sm:px-8">
        <p className="font-figure text-xl font-semibold">
          {rupees(listing.monthly_rent_paise)} <span className="font-sans text-sm font-normal text-muted">a month</span>
        </p>
        <h3 className="text-base font-semibold">
          <Link href={href} className="after:absolute after:inset-0 group-hover:underline">{name}</Link>
        </h3>
        <p className="text-sm text-muted">
          {FURNISHING[listing.furnishing]}
          {listing.carpet_area_sqft ? `, ${listing.carpet_area_sqft} sq ft` : ""}. Free: {availability(listing.available_from)}.
        </p>
        <div className="mt-2 flex items-center gap-6">
          <Link href={`${href}#book-visit`} className="relative inline-flex min-h-[44px] items-center rounded-md bg-brass px-6 text-[15px] font-semibold hover:bg-brass-dark">Book visit</Link>
          <a href={flatWhatsApp(listing)} className="relative inline-flex min-h-[44px] items-center text-[15px] font-semibold underline underline-offset-4">WhatsApp</a>
        </div>
      </div>
    </article>
  );
}
