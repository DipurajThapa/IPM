import type { Metadata } from "next";
import { EnquiryForm } from "@/components/forms/EnquiryForm";
import { SITE, whatsappLink } from "@/config/site";

export const metadata: Metadata = {
  alternates: { canonical: "/contact" },
  title: "Contact Ibhan",
  description: `Call or WhatsApp ${SITE.phoneDisplay}, or send a message. Office at ${SITE.address}.`,
};

export default function ContactPage() {
  return (
    <section className="bg-linen">
      <div className="mx-auto grid max-w-[1240px] gap-10 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:gap-20 lg:py-20">
        <div>
          <h1 className="text-4xl font-medium leading-tight lg:text-5xl">Contact Ibhan</h1>
          <dl className="mt-9 space-y-7 text-lg">
            <div>
              <dt className="text-muted">Call</dt>
              <dd><a href={SITE.phoneHref} className="text-3xl font-bold tracking-tight hover:underline">{SITE.phoneDisplay}</a></dd>
            </div>
            <div>
              <dt className="text-muted">WhatsApp</dt>
              <dd><a href={whatsappLink("Hello Ibhan, ")} className="font-semibold underline underline-offset-4">Start a chat on the same number</a></dd>
            </div>
            <div>
              <dt className="text-muted">Email</dt>
              <dd><a href={`mailto:${SITE.email}`} className="font-semibold underline underline-offset-4">{SITE.email}</a></dd>
            </div>
            <div>
              <dt className="text-muted">Office</dt>
              <dd className="font-semibold">{SITE.address}<br />{SITE.hours}</dd>
            </div>
          </dl>
        </div>
        <EnquiryForm source="website_contact" intent="general" title="Send a message" subtitle="Leave a phone number or an email and we will reply during office hours." notesLabel="Your message" />
      </div>
    </section>
  );
}
