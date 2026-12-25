import type { Metadata } from "next";
import { LINK } from "@/components/kit/look";
import { SITE } from "@/config/site";

export const metadata: Metadata = { title: "Privacy", alternates: { canonical: "/privacy" } };

const PARTS = [
  ["What we keep", "Your name, phone number, email and what you tell us about the flat you own or want. If you apply for a flat we also keep your application. If we manage your flat we keep the agreement, proof of ownership, visit photos, and rent and repair records."],
  ["What nobody sees on the site", "A listing never shows the owner's name, the unit number, private papers or inspection photos."],
  ["Who can open your papers", "You and Ibhan staff. A tenant cannot open the owner's papers, and an owner sees only what they need to choose a tenant."],
  ["Voice in the website assistant", "If you press the microphone, your browser turns your speech into text. Some browsers send the sound to the company that makes them to do this. Typing works without it."],
  ["What the assistant keeps", "The chat is lost when you leave the site. We keep your details only when you book a visit or ask us to contact you. Your messages may be sent to an AI service that writes the answers, so leave out ID and bank details."],
] as const;

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-[720px] px-4 py-14 sm:px-6 lg:py-20">
      <h1 className="text-4xl font-bold">What Ibhan does with your details</h1>
      {PARTS.map(([title, text]) => <section key={title} className="mt-8"><h2 className="text-xl font-bold">{title}</h2><p className="mt-2 text-lg text-muted">{text}</p></section>)}
      <section className="mt-8">
        <h2 className="text-xl font-bold">See, correct or remove your details</h2>
        <p className="mt-2 text-lg text-muted">Write to <a href={`mailto:${SITE.email}`} className={LINK}>{SITE.email}</a> or call <a href={SITE.phoneHref} className={LINK}>{SITE.phoneDisplay}</a>.</p>
      </section>
    </div>
  );
}
