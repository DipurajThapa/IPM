import Image from "next/image";
import { RentalSearch } from "@/components/rentals/RentalSearch";
import { OwnerCta } from "@/components/forms/OwnerCta";
import { BTN_LIGHT, WRAP } from "@/components/kit/site";

/** Full-width photograph with the search bar sitting across its lower edge. */
export function Hero() {
  return (
    <section>
      <div className="relative h-[580px] lg:h-[660px]">
        <Image src="/images/apartment-towers.webp" alt="Apartment towers in a gated community in Joka, Kolkata, above green trees" fill priority sizes="100vw" className="object-cover object-[70%_50%]" />
        <div className="absolute inset-0 bg-gradient-to-b from-ink/80 via-ink/55 to-ink/25" />
        <div className={`${WRAP} rise relative pt-28 text-center text-white lg:pt-36`}>
          <h1 className="mx-auto max-w-[22ch] text-[32px] font-bold leading-[1.15] sm:text-5xl lg:text-[54px]">
            Flats for rent and property management in Joka, Kolkata
          </h1>
          <p className="mx-auto mt-5 max-w-[56ch] text-base text-white/90 lg:text-lg">
            Renting: see the rent and deposit before you visit. Owning: we find the tenant, follow up the rent and look after your flat.
          </p>
          <p className="mt-7"><OwnerCta className={BTN_LIGHT} /></p>
        </div>
      </div>
      <div className={`${WRAP} relative -mt-16`}>
        <div className="rise mx-auto max-w-[900px] rounded-xl bg-white p-4 shadow-raised sm:p-5">
          <RentalSearch />
        </div>
      </div>
    </section>
  );
}
