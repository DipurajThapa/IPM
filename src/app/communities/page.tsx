import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { OwnerContact } from "@/components/home/OwnerContact";
import { PILL, SECTION } from "@/components/kit/site";
import { LINK } from "@/components/kit/look";
import { COMPLEXES } from "@/config/site";
import { getDb } from "@/db/client";
import { getPublicListings } from "@/lib/rentals";

export const metadata: Metadata = {
  title: "Gated communities we cover in Joka, Kolkata",
  description: `Flats for rent and property management in ${COMPLEXES.join(", ")} and the rest of Joka.`,
  alternates: { canonical: "/communities" },
};
export const dynamic = "force-dynamic";

export default async function CommunitiesPage() {
  const flats = await getPublicListings(await getDb());
  return (
    <>
      <div className={SECTION}>
        <h1 className="max-w-[20ch] text-4xl font-medium leading-tight lg:text-5xl">Apartments and gated communities we cover in Joka</h1>
        <p className="mt-5 max-w-[60ch] text-lg text-muted">
          Ibhan rents out and manages flats in {COMPLEXES.join(", ")} and elsewhere in Joka, Kolkata. In each society we handle tenant papers, police verification and gate entry for visits and repairs.
        </p>
        <Image src="/images/blog-society-entry.webp" alt="Entrance gate and driveway of a gated apartment community" width={1600} height={900} priority sizes="(max-width: 1180px) 100vw, 1130px" className="mt-10 aspect-[5/2] w-full rounded-lg object-cover" />
        <div className="mt-12 grid gap-5 sm:grid-cols-2">
          {COMPLEXES.map((name) => {
            const free = flats.filter((f) => f.complex_name === name).length;
            return (
              <section key={name} className="rounded-xl border border-line p-7">
                <h2 className="text-2xl font-medium">{name}</h2>
                <p className="mt-2 text-muted">{free === 0 ? "No flat is free today." : `${free} ${free === 1 ? "flat is" : "flats are"} free to rent.`}</p>
                <div className="mt-6 flex flex-wrap items-center gap-5">
                  <Link href={`/rentals?${new URLSearchParams({ complex: name })}`} className={PILL} aria-label={`See flats in ${name}`}>See flats</Link>
                  <Link href="#manage-my-flat" className={LINK}>I own a flat here</Link>
                </div>
              </section>
            );
          })}
        </div>
      </div>
      <OwnerContact />
    </>
  );
}
