import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { PageHero } from "@/components/ui/PageHero";
import { InfoCard, Section } from "@/components/ui/Section";

export interface Part { icon: LucideIcon; title: string; text: ReactNode }

/** The legal pages: the usual opening, then one card for each point. */
export function PlainPage({ path, title, intro, parts }: { path: string; title: string; intro: string; parts: Part[] }) {
  return (
    <>
      <PageHero path={path} title={title} intro={intro} image="/images/key-cabinet.webp" alt="Labelled flat keys kept in a cabinet" />
      <Section dark>
        <div className="grid gap-6 md:grid-cols-2">{parts.map((part) => <InfoCard key={part.title} {...part} />)}</div>
      </Section>
    </>
  );
}
