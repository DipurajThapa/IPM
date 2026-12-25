import Link from "next/link";
import { BedDouble, CalendarCheck, MessageCircle, Ruler, Sofa } from "lucide-react";
import { BTN, BTN_LINE } from "@/components/kit/site";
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
  const facts = [
    [BedDouble, `${listing.bhk} BHK`],
    ...(listing.carpet_area_sqft ? [[Ruler, `${listing.carpet_area_sqft} sq ft`]] : []),
    [Sofa, FURNISHING[listing.furnishing]],
  ] as [typeof Sofa, string][];
  return (
    <article className={`card card-hover reveal group relative overflow-hidden ${row ? "sm:grid sm:grid-cols-[minmax(0,320px)_1fr] sm:gap-2" : "flex flex-col"}`}>
      <div className={`relative ${row ? "sm:min-h-[230px]" : ""}`}>
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- served by our own document store, already resized on upload
          <img src={`/api/v1/documents/${cover}`} alt={`${listing.bhk} BHK flat for rent at ${listing.complex_name}, ${listing.locality}`} loading="lazy" className={photo} />
        ) : (
          <PhotoPlaceholder className={photo} />
        )}
        {listing.photo_ids.length > 1 ? <span className="absolute bottom-2.5 right-2.5 rounded-lg bg-ink/75 px-2.5 py-0.5 text-xs text-white">{listing.photo_ids.length} photos</span> : null}
      </div>
      <div className="flex grow flex-col justify-center gap-3 p-5">
        <h3 className="text-base font-medium">
          <Link href={href} className="after:absolute after:inset-0 group-hover:underline">{name}</Link>
        </h3>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 border-b border-line pb-3 text-sm text-muted">
          {facts.map(([Icon, text]) => <li key={text} className="flex items-center gap-1.5"><Icon className="h-4 w-4" aria-hidden="true" />{text}</li>)}
        </ul>
        <p className="font-figure text-xl font-semibold">
          {rupees(listing.monthly_rent_paise)} <span className="font-sans text-sm font-normal text-muted">a month. Free: {availability(listing.available_from)}</span>
        </p>
        <div className="mt-1 flex items-stretch gap-2">
          <Link href={`${href}#book-visit`} className={`relative grow !px-3 ${BTN}`}><CalendarCheck aria-hidden="true" />Book a free visit</Link>
          <a href={flatWhatsApp(listing)} aria-label="Ask about this flat on WhatsApp" title="Ask on WhatsApp" className={`relative shrink-0 !px-3 ${BTN_LINE}`}><MessageCircle aria-hidden="true" /></a>
        </div>
      </div>
    </article>
  );
}
