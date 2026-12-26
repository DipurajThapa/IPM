import type { Metadata } from "next";
import Link from "next/link";
import { Building2 } from "lucide-react";
import { OwnerContact } from "@/components/home/OwnerContact";
import { LINK } from "@/components/kit/look";
import { OwnerCta } from "@/components/forms/OwnerCta";
import { BTN } from "@/components/kit/site";
import { PageHero } from "@/components/ui/PageHero";
import { InfoCard, Section } from "@/components/ui/Section";
import { COMPLEXES } from "@/config/site";
import { getDb } from "@/db/client";
import { getPublicListings } from "@/lib/rentals";

export const metadata: Metadata = {
  title: "Flats for rent in Diamond Park, Godrej Se7en and other Joka communities",
  description: `Renting or owning in ${COMPLEXES.join(", ")}? See free flats, or have Ibhan handle tenant papers, police verification and gate entry.`,
  alternates: { canonical: "/communities" },
};
export const dynamic = "force-dynamic";

export default async function CommunitiesPage() {
  const flats = await getPublicListings(await getDb());
  return (
    <>
      <PageHero path="/communities" title="Gated community flats in Joka" intro={`We rent out and manage flats in ${COMPLEXES.join(", ")} and elsewhere in Joka, including tenant papers, police verification and gate entry.`} image="/images/blog-society-entry.webp" alt="Entrance gate and driveway of a gated apartment community" />
      <Section dark title="Choose your community">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {COMPLEXES.map((name) => {
            const free = flats.filter((f) => f.complex_name === name).length;
            const search = `/rentals?${new URLSearchParams({ complex: name })}`;
            const text = free === 0 ? "Homes here come up through the year. Tell us what you need and we will call you." : `${free} ${free === 1 ? "flat is" : "flats are"} free to rent now.`;
            return (
              <InfoCard key={name} icon={Building2} title={`Flats in ${name}`} text={text}>
                <Link href={free === 0 ? "/rentals#tell-us" : search} className={`${BTN} w-full`} aria-label={`${free === 0 ? "Tell me about flats in" : "See flats in"} ${name}`}>{free === 0 ? "Tell me when free" : "See flats"}</Link>
                <OwnerCta className={`${LINK} text-center`} icon={false} />
              </InfoCard>
            );
          })}
        </div>
      </Section>
      <OwnerContact />
    </>
  );
}
