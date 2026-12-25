import Image from "next/image";
import { RentalSearch } from "@/components/rentals/RentalSearch";
import { WRAP } from "@/components/kit/site";

/** Full-width photograph with the search bar sitting across its lower edge. */
export function Hero() {
  return (
    <section>
      <div className="relative h-[560px] lg:h-[660px]">
        <Image src="/images/apartment-towers.webp" alt="Apartment towers of a gated community above green trees" fill priority sizes="100vw" className="object-cover object-[70%_50%]" />
        <div className="absolute inset-0 bg-gradient-to-b from-ink/80 via-ink/50 to-ink/20" />
        <div className={`${WRAP} relative pt-32 text-center text-white lg:pt-40`}>
          <h1 className="mx-auto max-w-[20ch] text-[34px] font-medium leading-[1.15] sm:text-5xl lg:text-[56px]">
            Apartment rentals and property management in Joka
          </h1>
          <p className="mx-auto mt-5 max-w-[58ch] text-base text-white/90 lg:text-lg">
            Ibhan rents out and looks after flats in the gated communities of Joka, Kolkata: tenants, rent follow-up, visits and repairs.
          </p>
          <p className="mt-6">
            Own a flat here? <a href="#manage-my-flat" className="font-semibold underline underline-offset-4">Give us your flat</a>
          </p>
        </div>
      </div>
      <div className={`${WRAP} relative -mt-16`}>
        <div className="mx-auto max-w-[900px] rounded-3xl bg-white p-4 shadow-[0_12px_40px_rgba(38,41,36,.14)] sm:p-5">
          <RentalSearch />
        </div>
      </div>
    </section>
  );
}
