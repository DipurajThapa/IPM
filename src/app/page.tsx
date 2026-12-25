import Image from "next/image";
import Link from "next/link";
import { RentalSearch } from "@/components/rentals/RentalSearch";
import { FeaturedRentals } from "@/components/home/FeaturedRentals";
import { OwnerContact } from "@/components/home/OwnerContact";
import { SampleReport } from "@/components/home/SampleReport";
import { FaqList } from "@/components/ui/FaqList";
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
      <h3 className="text-xl font-semibold">{title}</h3>
      <ol className="mt-6 space-y-6">
        {steps.map(([name, text], i) => (
          <li key={name} className="grid grid-cols-[44px_1fr] gap-4">
            <span className="flex h-11 w-11 items-center justify-center rounded-md border border-line text-lg font-bold">{i + 1}</span>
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
      <section>
        <div className="mx-auto max-w-[1240px] px-4 pb-16 pt-12 sm:px-6 lg:pt-20">
          <h1 className="max-w-[20ch] text-3xl font-semibold leading-[1.2] sm:text-4xl">Flats in Joka that we have been inside.</h1>
          <div className="mt-8"><RentalSearch /></div>
          <p className="mt-6 text-muted">
            Own a flat here?{" "}
            <a href="#manage-my-flat" className="font-semibold text-ink underline underline-offset-4">Give us your flat</a>
          </p>
          <Image src="/images/living-room.jpg" alt="A bright living room with a sofa by the window" width={1600} height={1067} sizes="(max-width: 1240px) 100vw, 1190px" priority className="mt-12 h-[240px] w-full rounded-xl object-cover sm:h-[420px]" />
        </div>
      </section>

      <section className="border-t border-line bg-linen">
        <div className="mx-auto max-w-[1240px] px-4 py-12 sm:px-6 lg:py-16">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-3xl font-semibold leading-[1.2]">Flats you can rent now</h2>
            <Link href="/rentals" className="text-lg font-semibold underline underline-offset-[6px]">
              See all flats
            </Link>
          </div>
          <FeaturedRentals />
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
          <h2 className="text-3xl font-semibold leading-[1.2]">You live far away. The questions are always the same.</h2>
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
          <h2 className="max-w-[18ch] text-3xl font-semibold leading-[1.2]">What Ibhan does for your flat</h2>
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
                  <h3 className="text-2xl font-semibold leading-tight">{service.title}</h3>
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

      <section className="border-t border-line bg-linen">
        <div className="mx-auto grid max-w-[1240px] items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.2fr] lg:gap-20 lg:py-28">
          <div>
            <h2 className="text-3xl font-semibold leading-[1.2]">One report a month. No chasing.</h2>
            <p className="mt-5 max-w-[44ch] text-lg text-muted">
              It lists the rent, the visit, the repairs and what needs your decision next. If something urgent happens, we ring
              you first.
            </p>
          </div>
          <SampleReport />
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto max-w-[1240px] px-4 py-16 sm:px-6 lg:py-28">
          <h2 className="text-3xl font-semibold leading-[1.2]">How it works</h2>
          <div className="mt-10 grid gap-14 lg:grid-cols-2 lg:gap-20">
            <Steps title="If you own the flat" steps={OWNER_STEPS} />
            <Steps title="If you want to rent" steps={RENTER_STEPS} />
          </div>
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto grid max-w-[1240px] gap-8 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.8fr] lg:gap-20 lg:py-28">
          <h2 className="text-3xl font-semibold leading-[1.2]">Before you hand over the keys</h2>
          <FaqList items={OWNER_FAQS} />
        </div>
      </section>

      <OwnerContact />
    </>
  );
}
