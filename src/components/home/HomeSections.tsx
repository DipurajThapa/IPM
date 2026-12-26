import Image from "next/image";
import Link from "next/link";
import { Building2, KeyRound, MapPin, PhoneCall, TriangleAlert, UserCheck, Wrench } from "lucide-react";
import { BTN_LINE } from "@/components/kit/site";
import { GuideGrid } from "@/components/ui/GuideGrid";
import { InfoCard, Section } from "@/components/ui/Section";
import { GUIDES } from "@/content/guides";

const SERVICES = [
  { id: "renting", icon: KeyRound, title: "Find a tenant and follow up rent", text: "Stop fielding calls and chasing payments. We list your flat, show it, check each applicant and follow up the rent.", more: "How renting out works" },
  { id: "vacant", icon: Building2, title: "Look after your empty flat", text: "Catch damp and leaks early. We air the rooms, run the taps and read the meter, then send dated photos.", more: "What a visit covers" },
  { id: "repairs", icon: Wrench, title: "Repairs you approve first", text: "No surprise bills and no day off work. See the fault and the price, then we stay while it is fixed.", more: "How repairs work" },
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

/** The SPIN order: the owner's situation, the problem, what it leads to, and what changes with help. */
const OWNER_STORY = [
  { icon: MapPin, title: "Your flat is in Joka. You are not", text: "You work in another city or abroad, or you live across Kolkata and cannot keep dropping by." },
  { icon: PhoneCall, title: "Every small job waits for you", text: "Renters calling about viewings, rent to chase, a leaking tap, papers for the society office." },
  { icon: TriangleAlert, title: "Waiting makes it dearer", text: "An empty month earns nothing. Damp spreads in a shut flat, and a tenant nobody checked is hard to remove." },
  { icon: UserCheck, title: "Someone local takes it on", text: "We visit, check tenants, follow up rent and report to you. You still say yes or no to every decision." },
];

export function Services() {
  return (
    <Section tint title="Property management services for flat owners" lead="Choose one or all three, and pay only for what your flat needs.">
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
                  <li key={step} className="flex items-center gap-4 py-3 text-sm">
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

export function OwnerStory({ tint = false }: { tint?: boolean }) {
  return (
    <Section tint={tint} title="Own a flat in Joka but cannot look after it?" lead="Rental property management for owners in Kolkata, elsewhere in India and abroad.">
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {OWNER_STORY.map((card) => <InfoCard key={card.title} {...card} />)}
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
