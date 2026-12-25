import Link from "next/link";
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

export function ListingCard({ listing }: { listing: PublicListing }) {
  const [cover] = listing.photo_ids;
  return (
    <article className="group relative">
      {cover ? (
        // eslint-disable-next-line @next/next/no-img-element -- served by our own document store, already resized on upload
        <img
          src={`/api/v1/documents/${cover}`}
          alt={`${listing.bhk} BHK flat at ${listing.complex_name}`}
          loading="lazy"
          className="aspect-[4/3] w-full rounded-lg object-cover"
        />
      ) : (
        <PhotoPlaceholder className="aspect-[4/3] w-full rounded-lg" />
      )}
      <p className="mt-4 text-2xl font-bold tracking-tight">
        {rupees(listing.monthly_rent_paise)} <span className="text-base font-normal text-muted">a month</span>
      </p>
      <h3 className="mt-1 text-lg font-semibold">
        <Link href={`/rentals/${listing.public_slug}`} className="after:absolute after:inset-0 group-hover:underline">
          {listing.bhk} BHK at {listing.complex_name}
        </Link>
      </h3>
      <p className="mt-1 text-[15px] text-muted">
        {FURNISHING[listing.furnishing]}
        {listing.carpet_area_sqft ? `, ${listing.carpet_area_sqft} sq ft` : ""}. Free: {availability(listing.available_from)}.
      </p>
      <p className="mt-1 text-[15px] text-muted">Deposit {rupees(listing.security_deposit_paise)}</p>
    </article>
  );
}
