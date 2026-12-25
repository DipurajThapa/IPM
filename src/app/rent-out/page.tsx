import type { Metadata } from "next";
import Image from "next/image";
import { EnquiryForm } from "@/components/forms/EnquiryForm";
import { OWNER_MESSAGE, SITE, whatsappLink } from "@/config/site";

export const metadata: Metadata = {
  alternates: { canonical: "/rent-out" },
  title: "List your flat for rent in Joka",
  description: "Give your Joka flat to Ibhan to rent out. We photograph it, list it, show it and check the tenant. You choose who moves in.",
};

const NEXT = [
  ["We call you", "To hear about the flat, the rent you want and when it is free."],
  ["We visit the flat", "We photograph it and tell you what to fix before a tenant sees it."],
  ["You approve the listing", "Rent, deposit, photos and our fee, all agreed before it goes on this site."],
  ["You choose the tenant", "We show the flat and send you each applicant's papers."],
];

export default function RentOutPage() {
  return (
    <>
      <section className="bg-linen">
        <div className="mx-auto grid max-w-[1240px] gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1fr_1fr] lg:gap-20 lg:py-20">
          <div>
            <h1 className="text-4xl font-medium leading-tight lg:text-5xl">List your Joka flat for rent with Ibhan</h1>
            <p className="mt-5 max-w-[48ch] text-lg text-muted lg:text-xl">
              Renters see it here with its photos, rent and deposit. We answer their calls and open the door for every visit.
            </p>
            <Image src="/images/living-room.jpg" alt="Tidy, furnished living room with a sofa, wooden table and a large window" width={1248} height={832} priority sizes="(max-width: 1023px) 100vw, 580px" className="mt-8 aspect-[3/2] w-full rounded-lg object-cover" />
            <p className="mt-6 text-lg">
              Rather talk? <a href={SITE.phoneHref} className="font-semibold underline underline-offset-4">{SITE.phoneDisplay}</a> or{" "}
              <a href={whatsappLink(OWNER_MESSAGE)} className="font-semibold underline underline-offset-4">WhatsApp</a>
            </p>
          </div>
          <EnquiryForm
            source="website_owner"
            intent="rent_out"
            title="Tell us about your flat"
            subtitle="Give a phone number or an email so we can reach you."
            showPropertySummary
          />
        </div>
      </section>
      <section className="mx-auto max-w-[1240px] px-4 py-16 sm:px-6 lg:py-24">
        <h2 className="text-3xl font-medium leading-tight">After you send this</h2>
        <ol className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {NEXT.map(([title, text], i) => (
            <li key={title} className="border-t border-line pt-4">
              <span className="text-lg font-bold text-roof">{i + 1}</span>
              <h3 className="mt-1 text-xl font-semibold">{title}</h3>
              <p className="mt-2 text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
