import Image from "next/image";
import Link from "next/link";
import { GableHero } from "@/components/home/GableHero";
import { FeaturedRentals } from "@/components/home/FeaturedRentals";
import { OwnerContact } from "@/components/home/OwnerContact";
import { SampleReport } from "@/components/home/SampleReport";
import { RentalSearch } from "@/components/rentals/RentalSearch";
import { FaqList } from "@/components/ui/FaqList";
import { OWNER_MESSAGE, whatsappLink } from "@/config/site";
import { OWNER_FAQS } from "@/content/faqs";

// Listings come from the database, so the page is built on each visit.
export const dynamic = "force-dynamic";

const WORRIES = [
  {
    q: "Who actually goes to my flat?",
    a: "A named person from Ibhan. We keep a record of each key and who has it, and nobody else goes in without you knowing.",
  },
  {
    q: "How will I know what is going on?",
    a: "You get dated photos and a short note after every visit, and one report a month covering rent, repairs and anything coming up.",
  },
  {
    q: "What sort of tenant will I get?",
    a: "We meet them at the flat, collect ID and work papers and complete the police form. Then you say yes or no.",
  },
  {
    q: "Will I be overcharged for repairs?",
    a: "You see photos of the fault and a written price before work starts. We stay while it is done and send photos afterwards.",
  },
];

const SERVICES = [
  {
    id: "renting",
    title: "Rent it out",
    text: "We get the flat ready, photograph it, list it here and show it. Then come the tenant's papers, the agreement, the move-in record and the monthly rent follow-up.",
    image: "/images/flat-viewing.webp",
    alt: "Ibhan showing an empty flat to a couple, opening the balcony door",
  },
  {
    id: "vacant",
    title: "Look after it while it is empty",
    text: "We visit every two weeks or every month. We open the windows, run the taps, look for damp, read the meter and speak to the society office for you.",
    image: "/images/vacant-flat.webp",
    alt: "Ibhan caretaker opening the balcony door of an empty flat, sofa under a dust sheet",
  },
  {
    id: "repairs",
    title: "Get repairs done",
    text: "Plumbing, electrical, carpentry, painting and appliances. One written price, your approval, and someone from Ibhan in the flat until the job is finished.",
    image: "/images/sink-repair.webp",
    alt: "Plumber fixing a kitchen sink pipe while a supervisor notes the work",
  },
];

const OWNER_STEPS = [
  ["Send us the flat's details", "By form, call or WhatsApp."],
  ["We look at it together", "In person, or on a video call if you are away."],
  ["You get the fee in writing", "With a list of what is included and what is not."],
  ["We take the keys and start", "Your first photos and note follow the first visit."],
];

const RENTER_STEPS = [
  ["Pick a flat", "Every flat shows its rent and deposit."],
  ["Visit it with us", "Choose a time. Someone from Ibhan opens the door."],
  ["Send your papers", "ID and proof of work or study for each adult."],
  ["Sign and move in", "We photograph each room with you, so the deposit is fair to both sides."],
];

function Steps({ title, steps }: { title: string; steps: string[][] }) {
  return (
    <div>
      <h3 className="text-2xl font-bold">{title}</h3>
      <ol className="mt-6 space-y-6">
        {steps.map(([name, text], i) => (
          <li key={name} className="grid grid-cols-[44px_1fr] gap-4">
            <span className="flex h-11 w-11 items-center justify-center rounded-md bg-leaf text-lg font-bold text-pine">{i + 1}</span>
            <div>
              <h4 className="text-lg font-semibold">{name}</h4>
              <p className="text-muted">{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function HomePage() {
  return (
    <>
      <section className="overflow-hidden bg-leaf">
        <div className="mx-auto grid max-w-[1240px] items-center gap-12 px-4 pb-14 pt-10 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:gap-20 lg:pb-16 lg:pt-14">
          <div>
            <h1 className="text-[44px] font-bold leading-[1.04] sm:text-6xl lg:text-[72px]">
              Own a flat in Joka? Let Ibhan manage it.
            </h1>
            <p className="mt-6 max-w-[50ch] text-lg text-muted lg:text-xl lg:leading-relaxed">
              We find the tenant, follow up the rent, visit the flat and get repairs done. You approve the tenant and every
              bill. The rent goes straight to your bank account.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#manage-my-flat" className="inline-flex min-h-[54px] items-center rounded-md bg-brass px-7 text-lg font-semibold text-ink hover:bg-brass-dark">
                Manage my flat
              </a>
              <a href={whatsappLink(OWNER_MESSAGE)} className="inline-flex min-h-[54px] items-center rounded-md border border-ink/30 bg-white px-7 text-lg font-semibold hover:border-ink">
                WhatsApp us
              </a>
            </div>
          </div>
          <GableHero />
        </div>
      </section>

      <section aria-labelledby="find-flat" className="bg-pine text-white">
        <div className="mx-auto grid max-w-[1240px] gap-5 px-4 py-8 sm:px-6 lg:grid-cols-[280px_1fr] lg:items-end lg:gap-12">
          <h2 id="find-flat" className="text-2xl font-bold leading-tight">Looking for a flat to rent in Joka?</h2>
          <RentalSearch />
        </div>
      </section>

      <section className="mx-auto grid max-w-[1240px] gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.05fr] lg:gap-20 lg:py-28">
        <div className="relative min-h-[320px] overflow-hidden rounded-lg lg:min-h-[640px]">
          <Image
            src="/images/owner-abroad.webp"
            alt="Flat owner living abroad reading a message on his phone at the kitchen table"
            fill
            sizes="(max-width: 1023px) 100vw, 580px"
            className="object-cover object-[62%_50%]"
          />
        </div>
        <div>
          <h2 className="text-4xl font-bold leading-[1.1] lg:text-5xl">You live far away. The questions are always the same.</h2>
          <dl className="mt-8 divide-y divide-line">
            {WORRIES.map((item) => (
              <div key={item.q} className="py-6 first:pt-0">
                <dt className="text-xl font-semibold">{item.q}</dt>
                <dd className="mt-2 text-lg text-muted">{item.a}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto max-w-[1240px] px-4 py-16 sm:px-6 lg:py-28">
          <h2 className="max-w-[18ch] text-4xl font-bold leading-[1.1] lg:text-5xl">What Ibhan does for your flat</h2>
          <div className="mt-12 space-y-14 lg:space-y-20">
            {SERVICES.map((service, i) => (
              <article key={service.id} className="grid items-center gap-7 lg:grid-cols-12 lg:gap-16">
                <Image
                  src={service.image}
                  alt={service.alt}
                  width={1600}
                  height={1067}
                  sizes="(max-width: 1023px) 100vw, 700px"
                  className={`aspect-[3/2] w-full rounded-lg object-cover lg:col-span-7 ${i % 2 ? "lg:order-2" : ""}`}
                />
                <div className="lg:col-span-5">
                  <h3 className="text-3xl font-bold leading-tight">{service.title}</h3>
                  <p className="mt-4 text-lg text-muted">{service.text}</p>
                  <Link href={`/property-management#${service.id}`} className="mt-5 inline-block text-lg font-semibold text-pine underline decoration-brass decoration-2 underline-offset-[6px] hover:decoration-pine">
                    See everything included
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-leaf">
        <div className="mx-auto grid max-w-[1240px] items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.2fr] lg:gap-20 lg:py-28">
          <div>
            <h2 className="text-4xl font-bold leading-[1.1] lg:text-5xl">One report a month. No chasing.</h2>
            <p className="mt-5 max-w-[44ch] text-lg text-muted">
              It lists the rent, the visit, the repairs and what needs your decision next. If something urgent happens, we ring
              you first.
            </p>
          </div>
          <SampleReport />
        </div>
      </section>

      <section className="mx-auto max-w-[1240px] px-4 py-16 sm:px-6 lg:py-28">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-4xl font-bold leading-[1.1] lg:text-5xl">Flats you can rent now</h2>
          <Link href="/rentals" className="text-lg font-semibold text-pine underline decoration-brass decoration-2 underline-offset-[6px]">
            See all flats
          </Link>
        </div>
        <FeaturedRentals />
      </section>

      <section className="border-t border-line">
        <div className="mx-auto max-w-[1240px] px-4 py-16 sm:px-6 lg:py-28">
          <h2 className="text-4xl font-bold leading-[1.1] lg:text-5xl">How it works</h2>
          <div className="mt-10 grid gap-14 lg:grid-cols-2 lg:gap-20">
            <Steps title="If you own the flat" steps={OWNER_STEPS} />
            <Steps title="If you want to rent" steps={RENTER_STEPS} />
          </div>
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto grid max-w-[1240px] gap-8 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.8fr] lg:gap-20 lg:py-28">
          <h2 className="text-4xl font-bold leading-[1.1] lg:text-5xl">Before you hand over the keys</h2>
          <FaqList items={OWNER_FAQS} />
        </div>
      </section>

      <OwnerContact />
    </>
  );
}
