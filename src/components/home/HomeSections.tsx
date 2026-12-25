import Image from "next/image";
import Link from "next/link";
import { Building2, KeyRound, Wrench } from "lucide-react";
import { H2, PILL, SECTION } from "@/components/kit/site";
import { GUIDES } from "@/content/guides";

const SERVICES = [
  { id: "renting", icon: KeyRound, title: "Rent out your flat", text: "We get it ready, photograph it, list it and show it. Then the tenant's papers, the agreement, the move-in record and monthly rent follow-up." },
  { id: "vacant", icon: Building2, title: "Care for an empty flat", text: "We visit every two weeks or every month, air the rooms, run the taps, check for damp, read the meter and speak to the society office." },
  { id: "repairs", icon: Wrench, title: "Repairs and upkeep", text: "Plumbing, electrical, carpentry, painting and appliances. One written price, your approval, and someone from Ibhan there until it is done." },
];

const PATHS = [
  {
    title: "If you own the flat", image: "/images/key-handover.webp", alt: "Flat owners receiving keys in a bright living room",
    steps: ["Send us the flat's details by form, call or WhatsApp.", "We look at it together, in person or on a video call.", "You get the fee in writing, with what is included and what is not.", "We take the keys. Your first photos and note follow the first visit."],
  },
  {
    title: "If you want to rent", image: "/images/flat-viewing.webp", alt: "Couple being shown an empty flat with a balcony",
    steps: ["Pick a flat. Every one shows its rent and deposit.", "Visit it with someone from Ibhan.", "Send ID and proof of work or study for each adult.", "Sign and move in. We photograph each room with you."],
  },
];

const WORRIES = [
  ["Who actually goes to my flat?", "A named person from Ibhan. We record each key and who has it, and nobody else goes in without you knowing."],
  ["How will I know what is going on?", "Dated photos and a short note after every visit, and one report a month on rent, repairs and what is coming up."],
  ["What sort of tenant will I get?", "We meet them at the flat, collect ID and work papers and complete the police form. Then you say yes or no."],
  ["Will I be overcharged for repairs?", "You see photos of the fault and a written price before work starts. Photos again when it is done."],
];

export function Services() {
  return (
    <section className={SECTION}>
      <h2 className={H2}>Property management for flats in gated communities</h2>
      <div className="mt-12 grid divide-y divide-line md:grid-cols-3 md:divide-x md:divide-y-0">
        {SERVICES.map(({ id, icon: Icon, title, text }) => (
          <article key={id} className="flex flex-col items-start py-8 md:px-8 md:py-2 md:first:pl-0 md:last:pr-0">
            <Icon className="h-7 w-7" strokeWidth={1.5} aria-hidden="true" />
            <h3 className="mt-5 text-xl font-medium">{title}</h3>
            <p className="mt-3 grow text-[15px] text-muted">{text}</p>
            <Link href={`/property-management#${id}`} className={`mt-6 ${PILL}`} aria-label={`Learn more: ${title}`}>Learn more</Link>
          </article>
        ))}
      </div>
    </section>
  );
}

export function HowItWorks() {
  return (
    <section className={SECTION}>
      <h2 className={H2}>How renting and managing works</h2>
      <div className="mt-12 grid gap-12 lg:grid-cols-2 lg:gap-8">
        {PATHS.map((path, i) => (
          <article key={path.title}>
            <Image src={path.image} alt={path.alt} width={1600} height={900} sizes="(max-width: 1023px) 100vw, 570px" className="aspect-[5/2] w-full rounded-lg object-cover" />
            <div className="mt-5 grid grid-cols-[48px_1fr] gap-4">
              <span className="text-2xl font-medium" aria-hidden="true">0{i + 1}</span>
              <div>
                <h3 className="text-xl font-medium">{path.title}</h3>
                <ol className="mt-3 list-decimal space-y-2 pl-5 text-[15px] text-muted">{path.steps.map((s) => <li key={s}>{s}</li>)}</ol>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function Worries() {
  return (
    <section className="bg-linen">
      <div className={SECTION}>
        <h2 className={H2}>Living away from your flat? What owners ask first</h2>
        <dl className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {WORRIES.map(([q, a]) => (
            <div key={q} className="rounded-xl border border-line bg-white p-6">
              <dt className="text-lg font-medium">{q}</dt>
              <dd className="mt-3 text-[15px] text-muted">{a}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function GuideCards() {
  return (
    <section className={SECTION}>
      <h2 className={H2}>Guides for flat owners and renters</h2>
      <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {GUIDES.slice(0, 4).map((guide) => (
          <article key={guide.slug} className="group relative">
            <Image src={guide.coverImage} alt={guide.coverAlt} width={600} height={720} sizes="(max-width: 639px) 100vw, 280px" className="aspect-[5/6] w-full rounded-lg object-cover" />
            <h3 className="mt-4 text-base font-medium leading-snug">
              <Link href={`/blog/${guide.slug}`} className="after:absolute after:inset-0 group-hover:underline">{guide.title}</Link>
            </h3>
            <p className="mt-2 line-clamp-2 text-sm text-muted">{guide.summary}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
