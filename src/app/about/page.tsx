import type { Metadata } from "next";
import Image from "next/image";
import { OwnerContact } from "@/components/home/OwnerContact";
import { SITE } from "@/config/site";

export const metadata: Metadata = {
  alternates: { canonical: "/about" },
  title: "About Ibhan",
  description: "Ibhan looks after flats in Joka, Kolkata for owners who live elsewhere, and rents them to people who want to live there.",
};

const RULES = [
  ["The rent is yours", "It goes from the tenant to your bank account. Ibhan never holds it."],
  ["You approve spending", "No paid work starts until you have seen the fault and the price."],
  ["Your flat stays private", "A listing never shows your unit number, your name or your phone number."],
  ["Everything is written down", "The fee, the keys, the visits, the meter and the condition of each room."],
];

export default function AboutPage() {
  return (
    <>
      <section className="bg-linen">
        <div className="mx-auto grid max-w-[1240px] items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:gap-20 lg:py-20">
          <div>
            <h1 className="text-4xl font-medium leading-tight lg:text-5xl">We look after flats in Joka, and only in Joka</h1>
            <p className="mt-6 max-w-[52ch] text-lg text-muted lg:text-xl">
              Many flats here belong to people who work in other cities or live abroad. The flat still needs someone to open
              the windows, meet the plumber and answer the society office. That is our job.
            </p>
            <p className="mt-4 max-w-[52ch] text-lg text-muted lg:text-xl">
              Our office is at {SITE.address}. Keeping to one area
              means the person who looks after your flat already knows the society, the gate staff and the plumber.
            </p>
          </div>
          <Image src="/images/society-gate.webp" alt="Woman holding flat keys talking with the security guard at a housing society gate" width={1600} height={1067} priority sizes="(max-width: 1023px) 100vw, 580px" className="aspect-[4/3] w-full rounded-lg object-cover object-right" />
        </div>
      </section>
      <section className="mx-auto max-w-[1240px] px-4 py-16 sm:px-6 lg:py-24">
        <h2 className="text-3xl font-medium leading-tight">Four rules we work by</h2>
        <dl className="mt-10 grid gap-x-20 gap-y-10 md:grid-cols-2">
          {RULES.map(([title, text]) => (
            <div key={title} className="border-t border-line pt-4">
              <dt className="text-2xl font-semibold">{title}</dt>
              <dd className="mt-2 text-lg text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </section>
      <OwnerContact />
    </>
  );
}
