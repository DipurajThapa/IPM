import type { Metadata } from "next";
import { GuideGrid } from "@/components/ui/GuideGrid";
import { PageHero } from "@/components/ui/PageHero";
import { Section } from "@/components/ui/Section";
import { getDb } from "@/db/client";
import { publicGuides } from "@/lib/guides";

export const metadata: Metadata = {
  alternates: { canonical: "/blog" },
  title: "Joka flat rental and property management guides",
  description: "Practical guides on renting out, looking after and moving into a flat in Joka, Kolkata, including help for NRI owners.",
};

// Staff can publish or change a guide at any time.
export const dynamic = "force-dynamic";

export default async function BlogPage() {
  const guides = await publicGuides(await getDb());
  return (
    <>
      <PageHero path="/blog" title="Guides to owning and renting in Joka" intro="Checklists and plain advice from the ground, for owners, NRI owners and renters." image="/images/owner-video-call.webp" alt="Flat owner abroad on a video call about their flat" />
      <Section dark><h2 className="sr-only">All guides</h2><GuideGrid guides={guides} /></Section>
    </>
  );
}
