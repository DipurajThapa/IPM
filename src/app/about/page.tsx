import type { Metadata } from "next";
import Link from "next/link";
import { Building2, FileText, KeyRound, Lock, Wallet } from "lucide-react";
import { OwnerContact } from "@/components/home/OwnerContact";
import { OwnerCta } from "@/components/forms/OwnerCta";
import { BTN_LINE } from "@/components/kit/site";
import { PageHero } from "@/components/ui/PageHero";
import { InfoCard, Section } from "@/components/ui/Section";
import { SITE } from "@/config/site";

export const metadata: Metadata = {
  alternates: { canonical: "/about" },
  title: "About Ibhan: local property managers in Joka, Kolkata",
  description: "Ibhan is a local property management and flat rental service in Joka, Kolkata, for owners who live elsewhere and people looking for a home.",
};

const RULES = [
  { icon: Wallet, title: "The rent is yours", text: "It goes from the tenant to your bank account. Ibhan never holds it." },
  { icon: KeyRound, title: "You approve spending", text: "No paid work starts until you have seen the fault and the price." },
  { icon: Lock, title: "Your flat stays private", text: "A listing never shows your unit number, name or phone number." },
  { icon: FileText, title: "Everything is written down", text: "The fee, keys, visits, meter readings and the condition of each room." },
];

export default function AboutPage() {
  return (
    <>
      <PageHero path="/about" title="Local property managers in Joka, Kolkata" intro={`Many flats here belong to people who work in other cities or live abroad. Keys, repairs and tenants are hard to handle from far away. We are the person on the ground, based at ${SITE.address}, close to the societies we look after.`} image="/images/society-gate.webp" alt="Flat owner holding keys and talking with the guard at a society gate">
        <OwnerCta />
        <Link href="/rentals" className={BTN_LINE}><Building2 aria-hidden="true" />See flats for rent</Link>
      </PageHero>
      <Section dark title="Four promises we work by">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">{RULES.map((card) => <InfoCard key={card.title} {...card} />)}</div>
      </Section>
      <OwnerContact />
    </>
  );
}
