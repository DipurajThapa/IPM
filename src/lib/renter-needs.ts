import { z } from "zod";
import { AMENITIES, AMENITY_KEYS } from "@/config/amenities";

/** What a renter wants. Used by the enquiry form, the assistant and the staff desk. */
export const needsSchema = z.object({
  bhk: z.number().int().min(1).max(6).optional(),
  maxRentInr: z.number().int().positive().max(10_000_000).optional(),
  moveIn: z.string().trim().max(60).optional(),
  place: z.string().trim().max(120).optional(),
  furnishing: z.enum(["unfurnished", "semi_furnished", "fully_furnished"]).optional(),
  amenities: z.array(z.enum(AMENITY_KEYS)).max(20).optional(),
});

export type RenterNeeds = z.infer<typeof needsSchema>;

export function describeNeeds(n: RenterNeeds): string {
  return [
    n.bhk ? `${n.bhk} BHK` : "",
    n.maxRentInr ? `up to ₹${n.maxRentInr.toLocaleString("en-IN")} a month` : "",
    n.place ? `at ${n.place}` : "",
    n.furnishing ? n.furnishing.replace("_", "-") : "",
    n.amenities?.length ? `with ${n.amenities.map((a) => AMENITIES[a].toLowerCase()).join(", ")}` : "",
    n.moveIn ? `moving in ${n.moveIn}` : "",
  ].filter(Boolean).join(", ");
}

/** Size, budget and date are what staff need before they can offer a flat. */
export function missingNeeds(n: RenterNeeds): string[] {
  return [!n.bhk && "size", !n.maxRentInr && "budget", !n.moveIn && "move-in date"].filter((x): x is string => Boolean(x));
}
