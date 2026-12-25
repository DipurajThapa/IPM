import type { Metadata } from "next";

export const metadata: Metadata = { title: "How we work", alternates: { canonical: "/terms" } };

const PARTS = [
  ["For owners", "Ibhan manages your flat only after you sign an agreement and we check that the flat is yours. The signed agreement holds the fee and the full terms. You approve the listing, the tenant and every repair price. Only when water or power must be shut off in an emergency do we act first."],
  ["For renters", "Visiting a flat is free. Rent and deposit go from you to the owner's bank account, and the account is written in the agreement you sign. A visit or an application does not hold the flat until Ibhan tells you it is yours."],
  ["About the listings", "We check rent, deposit and dates with the owner before a flat goes on the site. They can change until you sign."],
  ["What we do not do", "Ibhan does not buy or sell flats on this site, and does not take payments on it."],
] as const;

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-[720px] px-4 py-14 sm:px-6 lg:py-20">
      <h1 className="text-4xl font-bold">How we work with you</h1>
      <p className="mt-3 text-lg text-muted">A short version in plain words. If it differs from the agreement you sign, the agreement counts.</p>
      {PARTS.map(([title, text]) => <section key={title} className="mt-8"><h2 className="text-xl font-bold">{title}</h2><p className="mt-2 text-lg text-muted">{text}</p></section>)}
    </div>
  );
}
