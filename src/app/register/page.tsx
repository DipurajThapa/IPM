import type { Metadata } from "next";
import Link from "next/link";
import { Home, KeyRound } from "lucide-react";
import { OwnerCta } from "@/components/forms/OwnerCta";
import { LINK } from "@/components/kit/look";
import { BTN } from "@/components/kit/site";
import { PageHero } from "@/components/ui/PageHero";
import { InfoCard, Section } from "@/components/ui/Section";

export const metadata: Metadata = { title: "Register as a flat owner or renter in Joka", alternates: { canonical: "/register" }, description: "Register with Ibhan as a flat owner in Joka, or find a flat for rent without a login." };

export default function RegisterPage() {
  return (
    <>
      <PageHero path="/register" title="How would you like to start?" intro="Pick the one that sounds like you." image="/images/hero-entrance.webp" alt="Entrance of an apartment building" />
      <Section>
        <div className="grid gap-6 md:grid-cols-2">
          <InfoCard icon={KeyRound} title="I own a flat" text="Tell us about it. We call, see the flat and send a written offer with a link to set up your login.">
            <OwnerCta />
            <Link href="/property-management" className={LINK}>See what we do</Link>
          </InfoCard>
          <InfoCard icon={Home} title="I need a home" text="Visit and apply without a login. You get one when you move in.">
            <Link href="/rentals" className={BTN}>See flats for rent</Link>
            <Link href="/rentals#tell-us" className={LINK}>Tell us what you need</Link>
          </InfoCard>
        </div>
        <p className="mt-10 text-center">Got a link from Ibhan? Open it to choose your password. Already have one? <Link href="/account" className={LINK}>Sign in</Link>. Do repairs? <Link href="/vendor-registration" className={LINK}>Work with us</Link>.</p>
      </Section>
    </>
  );
}
