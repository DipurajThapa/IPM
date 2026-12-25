import type { Metadata } from "next";
import Image from "next/image";
import { Check, ClipboardCheck, KeyRound, MessageCircle, PhoneCall, Plus, Search } from "lucide-react";
import { OwnerContact } from "@/components/home/OwnerContact";
import { SampleReport } from "@/components/home/SampleReport";
import { BTN, BTN_LINE } from "@/components/kit/site";
import { FaqList } from "@/components/ui/FaqList";
import { JsonLd } from "@/components/ui/JsonLd";
import { PageHero } from "@/components/ui/PageHero";
import { InfoCard, Section } from "@/components/ui/Section";
import { OWNER_MESSAGE, whatsappLink } from "@/config/site";
import { OWNER_FAQS } from "@/content/faqs";
import { faqPage } from "@/lib/seo";

export const metadata: Metadata = {
  alternates: { canonical: "/property-management" },
  title: "Rental property management in Joka, Kolkata, for local and NRI owners",
  description: "Property management services in Joka, Kolkata: tenant search and checks, rent follow-up, empty flat visits and repairs you approve first.",
};

const SERVICES = [
  {
    id: "renting",
    title: "Tenant search and rent management",
    intro: "You get the rent. We handle the calls, the visits and the paperwork.",
    image: "/images/key-handover.webp",
    alt: "Keys being handed to flat owners in a bright living room",
    groups: [
      ["Before a tenant", ["A walk-through and a list of what needs fixing", "Photos and a listing that hides your unit number", "Every viewing with someone from Ibhan present"]],
      ["Choosing and moving in", ["ID and work papers for each adult", "Police verification and society papers", "Photo record of rooms, meter and keys"]],
      ["Every month", ["Rent reminders and follow-up", "Your tenant's calls and repair requests", "Notice before the agreement ends"]],
    ],
  },
  {
    id: "vacant",
    title: "Empty flat maintenance",
    intro: "For a flat you keep closed, or have not yet decided about.",
    image: "/images/tap-check.webp",
    alt: "Caretaker testing a wash basin tap during an empty flat visit",
    groups: [
      ["On each visit", ["Windows and doors opened to air the rooms", "Every tap and flush run", "Walls, ceilings and balcony checked for damp", "Electricity meter photographed"]],
      ["After each visit", ["Dated photos sent to you", "A short note on what we found"]],
      ["In between", ["Record of who has each key", "Contact with the society office", "Reminders when bills are due"]],
    ],
  },
  {
    id: "repairs",
    title: "Flat repairs and upkeep",
    intro: "For any flat we manage, empty or rented.",
    image: "/images/fan-repair.webp",
    alt: "Electrician repairing a ceiling fan while a supervisor steadies the ladder",
    groups: [
      ["Before work starts", ["A visit and photos of the fault", "A written price with parts and labour apart", "Your approval"]],
      ["While it is done", ["Someone from Ibhan in the flat", "Gate entry arranged with the society"]],
      ["Afterwards", ["Photos of the finished work", "The bill in your monthly report"]],
    ],
  },
] as const;

/** Before, during and after. */
const STAGES = [Search, KeyRound, ClipboardCheck];

const FEES = [
  { title: "What the fee covers", note: "The figure depends on the flat, the services and how often we visit. You see it in writing before you sign.", icon: Check, items: ["Visits as often as we agree", "Photos and a note after each visit", "One report a month", "Rent follow-up and records", "Calls with your tenant and society office"] },
  { title: "What costs extra", note: "We tell you about each one first. Only an emergency water or power shut-off cannot wait.", icon: Plus, items: ["Repairs, parts and deep cleaning", "Electricity, society and tax bills", "Stamp duty, registration and legal fees", "Society move-in or move-out charges", "Tenant placement fee, agreed first"] },
];

export default function PropertyManagementPage() {
  return (
    <>
      <JsonLd data={faqPage(OWNER_FAQS)} />
      <PageHero title="Rental property management in Joka, Kolkata" intro="Earn from your flat or keep it in good shape, wherever you live. We agree the work, the visits and the fee in writing before we take the keys." image="/images/flat-viewing.webp" alt="Ibhan showing a flat to a couple">
        <a href="#manage-my-flat" className={BTN}><PhoneCall aria-hidden="true" />Get a call back</a>
        <a href={whatsappLink(OWNER_MESSAGE)} className={BTN_LINE}><MessageCircle aria-hidden="true" />Chat on WhatsApp</a>
      </PageHero>

      {SERVICES.map((service, i) => (
        <Section key={service.id} id={service.id} tint={i % 2 === 1} title={service.title} lead={service.intro}>
          <Image src={service.image} alt={service.alt} width={1600} height={600} sizes="(max-width: 1180px) 100vw, 1130px" className="arch-wide reveal mb-6 aspect-[2/1] w-full object-cover lg:aspect-[3/1]" />
          <div className="grid gap-6 md:grid-cols-3">
            {service.groups.map(([title, items], n) => (
              <InfoCard key={title} icon={STAGES[n]} title={title}>
                <ul className="w-full divide-y divide-line text-[15px] text-muted">{items.map((item) => <li key={item} className="py-3">{item}</li>)}</ul>
              </InfoCard>
            ))}
          </div>
        </Section>
      ))}

      <Section title="Clear fees, agreed in writing">
        <div className="grid gap-6 lg:grid-cols-2">
          {FEES.map(({ title, note, icon, items }) => (
            <InfoCard key={title} icon={icon} title={title} text={note}>
              <ul className="w-full divide-y divide-line">{items.map((x) => <li key={x} className="py-3">{x}</li>)}</ul>
            </InfoCard>
          ))}
        </div>
      </Section>

      <Section tint title="What you receive each month" lead="A plain report you can read in a minute."><SampleReport /></Section>
      <Section title="Questions owners ask"><FaqList items={OWNER_FAQS} /></Section>

      <OwnerContact />
    </>
  );
}
