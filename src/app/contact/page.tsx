import type { Metadata } from "next";
import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { EnquiryForm } from "@/components/forms/EnquiryForm";
import { LINK } from "@/components/kit/look";
import { PageHero } from "@/components/ui/PageHero";
import { InfoCard, Section } from "@/components/ui/Section";
import { SITE, whatsappLink } from "@/config/site";

export const metadata: Metadata = {
  alternates: { canonical: "/contact" },
  title: "Contact Ibhan property management in Joka",
  description: `Call or WhatsApp ${SITE.phoneDisplay}, or send a message. Office at ${SITE.address}.`,
};

const WAYS = [
  { icon: Phone, title: "Call us", value: SITE.phoneDisplay, href: SITE.phoneHref },
  { icon: MessageCircle, title: "WhatsApp", value: "Start a chat", href: whatsappLink("Hello Ibhan, ") },
  { icon: Mail, title: "Email", value: SITE.email, href: `mailto:${SITE.email}` },
  { icon: MapPin, title: "Visit us", value: `${SITE.address}. ${SITE.hours}` },
];

export default function ContactPage() {
  return (
    <>
      <PageHero path="/contact" title="Talk to us about your flat or your next home" intro="Tell us your situation and what is giving you trouble. Call, chat or write, and we reply during office hours." image="/images/inspector.webp" alt="Ibhan team member checking a flat" />
      <Section>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {WAYS.map(({ icon, title, value, href }) => (
            <InfoCard key={title} icon={icon} title={title} clickable={Boolean(href)} text={href ? <a href={href} className={`${LINK} break-all after:absolute after:inset-0`}>{value}</a> : value} />
          ))}
        </div>
        <div className="mt-6"><EnquiryForm source="website_contact" intent="general" title="Send us a message" subtitle="Leave a phone number or an email so we can reply." notesLabel="Your message" /></div>
      </Section>
    </>
  );
}
