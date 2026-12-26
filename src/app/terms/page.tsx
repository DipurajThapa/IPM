import type { Metadata } from "next";
import { Ban, Home, KeyRound, ListChecks } from "lucide-react";
import { PlainPage } from "@/components/ui/PlainPage";

export const metadata: Metadata = { title: "How we work", alternates: { canonical: "/terms" }, description: "How Ibhan works with flat owners and renters in Joka, in plain words." };

const PARTS = [
  { icon: KeyRound, title: "For owners", text: "Ibhan manages your flat only after you sign an agreement and we check that the flat is yours. The signed agreement holds the fee and the full terms. You approve the listing, the tenant and every repair price. Only when water or power must be shut off in an emergency do we act first." },
  { icon: Home, title: "For renters", text: "Visiting a flat is free. Rent and deposit go from you to the owner's bank account, and the account is written in the agreement you sign. A visit or an application does not hold the flat until Ibhan tells you it is yours." },
  { icon: ListChecks, title: "About the listings", text: "We check rent, deposit and dates with the owner before a flat goes on the site. They can change until you sign." },
  { icon: Ban, title: "What we do not do", text: "Ibhan does not buy or sell flats on this site, and does not take payments on it." },
];

export default function TermsPage() {
  return <PlainPage path="/terms" title="How we work with you" intro="A short version in plain words. If it differs from the agreement you sign, the agreement counts." parts={PARTS} />;
}
