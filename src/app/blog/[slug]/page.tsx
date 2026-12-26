import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen } from "lucide-react";
import { ArticleBody } from "@/components/blog/ArticleBody";
import { OwnerContact } from "@/components/home/OwnerContact";
import { OwnerCta } from "@/components/forms/OwnerCta";
import { BTN_LINE } from "@/components/kit/site";
import { GuideGrid } from "@/components/ui/GuideGrid";
import { JsonLd } from "@/components/ui/JsonLd";
import { PageHero } from "@/components/ui/PageHero";
import { Section } from "@/components/ui/Section";
import { siteUrl } from "@/config/site";
import { getDb } from "@/db/client";
import { publicGuides } from "@/lib/guides";

type Props = { params: Promise<{ slug: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const guide = (await publicGuides(await getDb())).find((g) => g.slug === slug);
  if (!guide) return {};
  const card = { title: guide.title, description: guide.summary, images: [guide.articleImage] };
  return {
    title: guide.title, description: guide.summary, alternates: { canonical: `/blog/${slug}` },
    openGraph: { ...card, type: "article", url: `/blog/${slug}`, publishedTime: guide.publishedAt, modifiedTime: guide.updatedAt },
    twitter: { ...card, card: "summary_large_image" },
  };
}

export default async function GuidePage({ params }: Props) {
  const { slug } = await params;
  const guides = await publicGuides(await getDb());
  const guide = guides.find((g) => g.slug === slug);
  if (!guide) notFound();
  const date = new Date(guide.publishedAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "Article", headline: guide.title, description: guide.summary, datePublished: guide.publishedAt, dateModified: guide.updatedAt ?? guide.publishedAt, image: `${siteUrl()}${guide.articleImage}`, author: { "@id": `${siteUrl()}/#business` }, publisher: { "@id": `${siteUrl()}/#business` } }} />
      <PageHero path="/blog" leaf={[`/blog/${slug}`, guide.title]} title={guide.title} intro={guide.summary} image={guide.articleImage} alt={guide.articleAlt}>
        <OwnerCta />
        <Link href="/blog" className={BTN_LINE}><BookOpen aria-hidden="true" />All guides</Link>
      </PageHero>
      <Section>
        <article className="card mx-auto max-w-[800px] p-6 sm:p-10">
          <p className="mb-8 border-b border-line pb-4 text-muted">Published {date}</p>
          <ArticleBody sections={guide.sections} />
        </article>
      </Section>
      <Section dark title="Read next"><GuideGrid guides={guides.filter((g) => g.slug !== slug).slice(0, 3)} /></Section>
      <OwnerContact />
    </>
  );
}
