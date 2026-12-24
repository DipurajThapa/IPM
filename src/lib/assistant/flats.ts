import { COMPLEXES } from "@/config/site";
import type { DbClient } from "@/db/client";
import { amenityNames } from "@/config/amenities";
import { getPublicListings, type PublicListing } from "@/lib/rentals";
import type { RenterNeeds } from "@/lib/renter-needs";

const MAX_SHOWN = 4;

/** What the page draws as a card. The figures come straight from the listing, never from the model. */
export interface FlatCard { slug: string; title: string; rentPaise: number; depositPaise: number; freeFrom: string; photoId: string | null; exact: boolean }

export const toCard = (l: PublicListing, exact: boolean): FlatCard => ({
  slug: l.public_slug,
  title: `${l.bhk} BHK at ${l.complex_name}`,
  rentPaise: Number(l.monthly_rent_paise),
  depositPaise: Number(l.security_deposit_paise),
  freeFrom: l.available_from,
  photoId: l.photo_ids[0] ?? null,
  exact,
});

export const flatFacts = (l: PublicListing) => ({
  slug: l.public_slug, headline: l.headline, description: l.description, complex: l.complex_name, area: l.locality, size: `${l.bhk} BHK`,
  rent_inr_a_month: Number(l.monthly_rent_paise) / 100, deposit_inr: Number(l.security_deposit_paise) / 100, free_from: l.available_from,
  furnishing: l.furnishing, carpet_area_sq_ft: l.carpet_area_sqft, has: amenityNames(l.amenities), photos: l.photo_ids.length,
});

/** How far a flat is from what the renter asked for. Zero is a match. */
function distance(l: PublicListing, n: RenterNeeds): number {
  const rent = Number(l.monthly_rent_paise) / 100;
  return (n.bhk ? Math.abs(l.bhk - n.bhk) * 2 : 0)
    + (n.maxRentInr && rent > n.maxRentInr ? 1 + (rent - n.maxRentInr) / n.maxRentInr * 4 : 0)
    + (n.place && !`${l.complex_name} ${l.locality}`.toLowerCase().includes(n.place.toLowerCase()) ? 1 : 0)
    + (n.furnishing && l.furnishing !== n.furnishing ? 1 : 0)
    + (n.amenities ?? []).filter((a) => !l.amenities.includes(a)).length;
}

/** Flats on the site now that match, or the nearest ones, clearly marked as not a match. */
export async function findFlats(db: DbClient, needs: RenterNeeds, freeBy?: string): Promise<{ exact: boolean; flats: PublicListing[] }> {
  const all = await getPublicListings(db);
  const ranked = all.map((l) => ({ l, d: distance(l, needs) + (freeBy && l.available_from > freeBy ? 1 : 0) })).sort((a, b) => a.d - b.d);
  const matches = ranked.filter((r) => r.d === 0);
  return { exact: matches.length > 0, flats: (matches.length ? matches : ranked).slice(0, MAX_SHOWN).map((r) => r.l) };
}

export const complexIn = (words: string) => COMPLEXES.find((c) => words.toLowerCase().includes(c.toLowerCase()));
