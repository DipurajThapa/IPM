import type { Metadata } from "next";
import { Bot, EyeOff, FileLock2, Mic, NotebookPen, UserCog } from "lucide-react";
import { LINK } from "@/components/kit/look";
import { PlainPage } from "@/components/ui/PlainPage";
import { SITE } from "@/config/site";

export const metadata: Metadata = { title: "Privacy", alternates: { canonical: "/privacy" }, description: "What Ibhan keeps about owners and renters, who can see it, and how to have it removed." };

const PARTS = [
  { icon: NotebookPen, title: "What we keep", text: "Your name, phone number, email and what you tell us about the flat you own or want. If you apply for a flat we also keep your application. If we manage your flat we keep the agreement, proof of ownership, visit photos, and rent and repair records." },
  { icon: EyeOff, title: "What nobody sees on the site", text: "A listing never shows the owner's name, the unit number, private papers or inspection photos." },
  { icon: FileLock2, title: "Who can open your papers", text: "You and Ibhan staff. A tenant cannot open the owner's papers, and an owner sees only what they need to choose a tenant." },
  { icon: Mic, title: "Voice in the website assistant", text: "If you press the microphone, your browser turns your speech into text. Some browsers send the sound to the company that makes them to do this. Typing works without it." },
  { icon: Bot, title: "What the assistant keeps", text: "The chat is lost when you leave the site. We keep your details only when you book a visit or ask us to contact you. Your messages may be sent to an AI service that writes the answers, so leave out ID and bank details." },
  {
    icon: UserCog,
    title: "See, correct or remove your details",
    text: <>Write to <a href={`mailto:${SITE.email}`} className={`${LINK} break-all`}>{SITE.email}</a> or call <a href={SITE.phoneHref} className={LINK}>{SITE.phoneDisplay}</a>.</>,
  },
];

export default function PrivacyPage() {
  return <PlainPage path="/privacy" title="What Ibhan does with your details" intro="What we keep, who can see it and how to have it removed." parts={PARTS} />;
}
