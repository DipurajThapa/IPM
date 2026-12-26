import type { Metadata } from "next";
import { Camera, ListChecks, MessageCircle, PhoneCall, UserCheck } from "lucide-react";
import { OwnerStory } from "@/components/home/HomeSections";
import { OwnerCta } from "@/components/forms/OwnerCta";
import { OwnerRequestForm } from "@/components/forms/OwnerRequestForm";
import { BTN_LINE } from "@/components/kit/site";
import { PageHero } from "@/components/ui/PageHero";
import { InfoCard, Section } from "@/components/ui/Section";
import { OWNER_MESSAGE, whatsappLink } from "@/config/site";

export const metadata: Metadata = {
  alternates: { canonical: "/rent-out" },
  title: "Rent out your flat in Joka: tenant search and checks",
  description: "Flat in Joka sitting empty? Ibhan photographs, lists and shows it, then checks each applicant's papers. You approve the rent and choose the tenant.",
};

const NEXT = [
  { icon: PhoneCall, title: "1. We call you", text: "To hear about your flat, the rent you hope for and when it is free." },
  { icon: Camera, title: "2. We visit and photograph it", text: "And tell you what to fix before a renter sees it." },
  { icon: ListChecks, title: "3. You approve the listing", text: "Rent, deposit, photos and our fee, agreed before it goes online." },
  { icon: UserCheck, title: "4. You choose the tenant", text: "We show the flat, check each applicant's papers and send you a summary." },
];

export default function RentOutPage() {
  return (
    <>
      <PageHero path="/rent-out" title="Rent out your flat in Joka with confidence" intro="An empty flat earns nothing, and viewings eat your weekends. We list it, show it and check every applicant. You decide who moves in." image="/images/living-room.webp" alt="Tidy furnished living room in a flat ready to rent">
        <OwnerCta />
        <a href={whatsappLink(OWNER_MESSAGE)} className={BTN_LINE}><MessageCircle aria-hidden="true" />Chat on WhatsApp</a>
      </PageHero>
      <OwnerStory />
      <Section id="list-form" title="Tell us about your flat" lead="A phone number or email is enough. The rest helps us quote faster.">
        <div className="card mx-auto max-w-[640px]"><OwnerRequestForm /></div>
      </Section>
      <Section dark title="What happens next">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">{NEXT.map((card) => <InfoCard key={card.title} {...card} />)}</div>
      </Section>
    </>
  );
}
