import Image from "next/image";
import Link from "next/link";
import { BadgeIndianRupee, Building2, CameraIcon, KeyRound, UserCheck, Wrench } from "lucide-react";
import { BTN_LINE } from "@/components/kit/site";
import { GuideGrid } from "@/components/ui/GuideGrid";
import { InfoCard, Section } from "@/components/ui/Section";
import { GUIDES } from "@/content/guides";

const SERVICES = [
  { id: "renting", icon: KeyRound, title: "Find a tenant and collect rent", text: "We photograph and list your flat, show it to renters, check their papers and follow up the rent every month.", more: "How renting out works" },
  { id: "vacant", icon: Building2, title: "Care for your empty flat", text: "Regular visits to air the rooms, run the taps, check for damp and read the meter, with dated photos for you.", more: "What a visit covers" },
  { id: "repairs", icon: Wrench, title: "Repairs without the running around", text: "See the fault and the price first. Once you approve, we stay in the flat until the work is finished.", more: "How repairs work" },
];

const PATHS = [
  {
    title: "Renting out your flat", image: "/images/key-handover.webp", alt: "Flat owners receiving keys in a bright living room in Kolkata",
    steps: ["Tell us about your flat by form, call or WhatsApp.", "See it with us, in person or on a video call.", "Get our fee and what it covers, in writing.", "Hand over the keys. Photos and a note follow our first visit."],
  },
  {
    title: "Renting a home", image: "/images/flat-viewing.webp", alt: "Couple viewing a flat for rent with a balcony in Joka",
    steps: ["Choose a flat. Rent and deposit are shown up front.", "Book a free visit and see it with us.", "Share ID and proof of work or study for each adult.", "Sign and move in, with every room photographed."],
  },
];

const WORRIES = [
  { icon: UserCheck, title: "Who goes into my flat?", text: "A named person from Ibhan. We record who holds each key, and nobody else goes in without you knowing." },
  { icon: CameraIcon, title: "How will I know what is happening?", text: "Dated photos after every visit, and one monthly report on rent, repairs and what comes next." },
  { icon: KeyRound, title: "Who will the tenant be?", text: "We meet them, collect ID and work papers and complete the police form. You say yes or no." },
  { icon: BadgeIndianRupee, title: "What will repairs cost?", text: "You see photos of the fault and a written price before any work starts." },
];

export function Services() {
  return (
    <Section tint title="Property management services for flat owners" lead="Choose one or all three. Made for owners in Kolkata, elsewhere in India and abroad.">
      <div className="grid gap-6 md:grid-cols-3">
        {SERVICES.map(({ id, more, ...card }) => (
          <InfoCard key={id} {...card} clickable>
            <Link href={`/property-management#${id}`} className={`${BTN_LINE} w-full after:absolute after:inset-0`}>{more}</Link>
          </InfoCard>
        ))}
      </div>
    </Section>
  );
}

export function HowItWorks() {
  return (
    <Section title="How it works" lead="Four steps, whether you own a flat or want to rent one.">
      <div className="grid gap-6 lg:grid-cols-2">
        {PATHS.map((path) => (
          <article key={path.title} className="card reveal overflow-hidden">
            <Image src={path.image} alt={path.alt} width={1600} height={900} sizes="(max-width: 1023px) 100vw, 570px" className="aspect-[5/2] w-full object-cover" />
            <div className="p-7">
              <h3 className="text-center text-xl font-medium">{path.title}</h3>
              <ol className="mt-5 divide-y divide-line">
                {path.steps.map((step, i) => (
                  <li key={step} className="flex items-center gap-4 py-3 text-[15px]">
                    <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-leaf font-semibold text-pine">{i + 1}</span>
                    <span className="text-muted">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </article>
        ))}
      </div>
    </Section>
  );
}

export function Worries() {
  return (
    <Section tint title="NRI or living away from Kolkata?" lead="These are the four things owners ask us first.">
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {WORRIES.map((card) => <InfoCard key={card.title} {...card} />)}
      </div>
    </Section>
  );
}

export function GuideCards() {
  return (
    <Section title="Guides for owners and renters in Joka">
      <GuideGrid guides={GUIDES.slice(0, 3)} />
    </Section>
  );
}
