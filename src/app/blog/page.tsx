import type { Metadata } from "next";
import { GuideGrid } from "@/components/ui/GuideGrid";
import { PageHero } from "@/components/ui/PageHero";
import { Section } from "@/components/ui/Section";
import { GUIDES } from "@/content/guides";

export const metadata: Metadata = {
  alternates: { canonical: "/blog" },
  title: "Joka flat rental and property management guides",
  description: "Practical guides on renting out, looking after and moving into a flat in Joka, Kolkata, including help for NRI owners.",
};

export default function BlogPage() {
  return (
    <>
      <PageHero path="/blog" title="Guides to owning and renting in Joka" intro="Checklists and plain advice from the ground, for owners, NRI owners and renters." image="/images/owner-video-call.webp" alt="Flat owner abroad on a video call about their flat" />
      <Section dark><GuideGrid guides={GUIDES} /></Section>
    </>
  );
}
