import type { Metadata } from "next";
import Image from "next/image";
import { OwnerContact } from "@/components/home/OwnerContact";
import { SampleReport } from "@/components/home/SampleReport";
import { FaqList } from "@/components/ui/FaqList";
import { OWNER_MESSAGE, whatsappLink } from "@/config/site";
import { OWNER_FAQS } from "@/content/faqs";
import { JsonLd } from "@/components/ui/JsonLd";
import { faqPage } from "@/lib/seo";

export const metadata: Metadata = {
  alternates: { canonical: "/property-management" },
  title: "Property management for apartments in Joka, Kolkata",
  description:
    "What Ibhan does for flat owners in Joka: finding and checking tenants, rent follow-up, visits to empty flats, and repairs you approve first.",
};

const SERVICES = [
  {
    id: "renting",
    title: "Renting out your flat",
    intro: "For owners who want a tenant and a monthly rent without handling calls, visits and paperwork.",
    image: "/images/key-handover.webp",
    alt: "Man in a blue shirt handing flat keys to a smiling couple in a bright living room",
    groups: [
      ["Before a tenant", ["Walk through the flat and list what needs fixing", "Photos and a listing that hides your unit number", "Every viewing done with someone from Ibhan present"]],
      ["Choosing and moving in", ["ID and work papers for each adult", "Police verification form and society papers", "Photo record of each room, the meter and the keys"]],
      ["Every month after", ["Rent reminder and follow-up", "Tenant's calls and repair requests", "Notice before the agreement ends"]],
    ],
  },
  {
    id: "vacant",
    title: "Looking after an empty flat",
    intro: "For owners who keep the flat closed, or have not decided what to do with it yet.",
    image: "/images/tap-check.webp",
    alt: "Caretaker with a notebook testing the wash basin tap in an empty flat",
    groups: [
      ["On each visit", ["Windows and doors opened to air the rooms", "Every tap and flush run", "Walls, ceilings and balcony checked for damp", "Electricity meter photographed"]],
      ["After each visit", ["Dated photos sent to you", "A short note on what we found"]],
      ["In between", ["Record of who has each key", "Contact with the society office", "Reminders when bills are due"]],
    ],
  },
  {
    id: "repairs",
    title: "Repairs and upkeep",
    intro: "For any flat we manage, empty or rented.",
    image: "/images/fan-repair.webp",
    alt: "Electrician on a stepladder fixing a ceiling fan while a supervisor steadies the ladder",
    groups: [
      ["Before work starts", ["A visit and photos of the fault", "A written price with parts and labour apart", "Your approval"]],
      ["While it is done", ["Someone from Ibhan in the flat", "Gate entry arranged with the society"]],
      ["Afterwards", ["Photos of the finished work", "The bill in your monthly report"]],
    ],
  },
] as const;

const INCLUDED = ["Visits at the frequency we agree", "Photos and a note after each visit", "One report a month", "Rent follow-up and record keeping", "Calls with your tenant and society office"];
const EXTRA = ["Repairs, parts and deep cleaning", "Electricity, society and tax bills", "Stamp duty, registration and legal fees", "Society charges for moving in or out", "Tenant placement fee, agreed first"];

export default function PropertyManagementPage() {
  return (
    <>
      <JsonLd data={faqPage(OWNER_FAQS)} />
      <section className="bg-linen">
        <div className="mx-auto max-w-[1240px] px-4 pb-12 pt-12 sm:px-6 lg:pb-16 lg:pt-20">
          <h1 className="max-w-[17ch] text-4xl font-medium leading-tight lg:text-5xl">Everything your Joka flat needs, done for you</h1>
          <p className="mt-6 max-w-[56ch] text-lg text-muted lg:text-xl">
            Choose one service or all three. We agree the work, the visits and the fee in writing before we take the keys.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#manage-my-flat" className="inline-flex min-h-[54px] items-center rounded-full bg-ink px-7 text-lg font-semibold text-white hover:bg-black">Manage my flat</a>
            <a href={whatsappLink(OWNER_MESSAGE)} className="inline-flex min-h-[54px] items-center rounded-full border border-ink/30 bg-white px-7 text-lg font-semibold hover:border-ink">WhatsApp us</a>
          </div>
          <nav aria-label="Services" className="mt-12 flex flex-wrap gap-x-8 gap-y-2 text-lg">
            {SERVICES.map((s) => (
              <a key={s.id} href={`#${s.id}`} className="font-semibold text-ink underline decoration-line decoration-2 underline-offset-[6px]">{s.title}</a>
            ))}
          </nav>
        </div>
      </section>

      {SERVICES.map((service) => (
        <section key={service.id} id={service.id} className="scroll-mt-20 border-b border-line lg:scroll-mt-[88px]">
          <div className="mx-auto max-w-[1240px] px-4 py-16 sm:px-6 lg:py-24">
            <div className="grid items-end gap-8 lg:grid-cols-[1fr_1.2fr] lg:gap-20">
              <div>
                <h2 className="text-3xl font-medium leading-tight">{service.title}</h2>
                <p className="mt-4 text-lg text-muted">{service.intro}</p>
              </div>
              <Image src={service.image} alt={service.alt} width={1600} height={1067} sizes="(max-width: 1023px) 100vw, 640px" className="aspect-[2/1] w-full rounded-lg object-cover" />
            </div>
            <div className="mt-10 grid gap-8 md:grid-cols-3">
              {service.groups.map(([title, items]) => (
                <div key={title} className="border-t border-line pt-4">
                  <h3 className="text-xl font-semibold">{title}</h3>
                  <ul className="mt-3 list-disc space-y-2 pl-5 text-muted marker:text-muted">
                    {items.map((item) => <li key={item}>{item}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>
      ))}

      <section className="mx-auto grid max-w-[1240px] gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:gap-20 lg:py-24">
        <div>
          <h2 className="text-3xl font-medium leading-tight">What the fee covers</h2>
          <p className="mt-4 text-lg text-muted">It depends on the flat, the services and how often we visit. You see the figure in writing before you sign.</p>
          <ul className="mt-6 divide-y divide-line border-y border-line text-lg">{INCLUDED.map((x) => <li key={x} className="py-3">{x}</li>)}</ul>
        </div>
        <div>
          <h2 className="text-3xl font-medium leading-tight">What costs extra</h2>
          <p className="mt-4 text-lg text-muted">We tell you about each of these first. Only cutting off water or power in an emergency cannot wait.</p>
          <ul className="mt-6 divide-y divide-line border-y border-line text-lg">{EXTRA.map((x) => <li key={x} className="py-3">{x}</li>)}</ul>
        </div>
      </section>

      <section className="bg-linen">
        <div className="mx-auto grid max-w-[1240px] items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.2fr] lg:gap-20 lg:py-24">
          <h2 className="text-3xl font-medium leading-tight">What you receive each month</h2>
          <SampleReport />
        </div>
      </section>

      <section className="mx-auto grid max-w-[1240px] gap-8 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.8fr] lg:gap-20 lg:py-24">
        <h2 className="text-3xl font-medium leading-tight">Questions owners ask</h2>
        <FaqList items={OWNER_FAQS} />
      </section>

      <OwnerContact />
    </>
  );
}
