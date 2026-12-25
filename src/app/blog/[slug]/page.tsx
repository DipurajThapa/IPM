import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleBody } from "@/components/blog/ArticleBody";
import { JsonLd } from "@/components/ui/JsonLd";
import { SITE, siteUrl } from "@/config/site";
import { GUIDES } from "@/content/guides";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return GUIDES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const guide = GUIDES.find((g) => g.slug === slug);
  return { title: guide?.title, description: guide?.summary, alternates: { canonical: `/blog/${slug}` } };
}

export default async function GuidePage({ params }: Props) {
  const { slug } = await params;
  const guide = GUIDES.find((g) => g.slug === slug);
  if (!guide) notFound();
  const date = new Date(guide.publishedAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

  return (
    <article className="mx-auto max-w-[1240px] px-4 py-10 sm:px-6 lg:py-16">
      <JsonLd data={{ "@context": "https://schema.org", "@type": "Article", headline: guide.title, description: guide.summary, datePublished: guide.publishedAt, image: `${siteUrl()}${guide.articleImage}`, author: { "@id": `${siteUrl()}/#business` }, publisher: { "@id": `${siteUrl()}/#business` } }} />
      <Link href="/blog" className="inline-flex min-h-[44px] items-center font-semibold text-ink underline underline-offset-4">All guides</Link>
      <h1 className="mt-4 max-w-[22ch] text-4xl font-medium leading-tight lg:text-5xl">{guide.title}</h1>
      <p className="mt-5 max-w-[62ch] text-xl text-muted">{guide.summary}</p>
      <p className="mt-3 text-muted">Published {date}</p>
      <Image src={guide.articleImage} alt={guide.articleAlt} width={1200} height={675} priority sizes="(max-width: 1239px) 100vw, 1200px" className="mt-9 aspect-[2/1] w-full rounded-lg object-cover" />
      <div className="mt-12 grid items-start gap-12 lg:grid-cols-[minmax(0,68ch)_1fr] lg:gap-20">
        <ArticleBody sections={guide.sections} />
        <aside className="rounded-lg bg-ink p-7 text-white lg:sticky lg:top-[112px]">
          <h2 className="text-2xl font-bold">Rather have it done for you?</h2>
          <p className="mt-3 text-white/80">Ibhan manages flats in Joka for owners who are busy or live elsewhere.</p>
          <Link href="/#manage-my-flat" className="mt-6 flex min-h-[50px] items-center justify-center rounded-full bg-ink font-semibold text-white hover:bg-black">Manage my flat</Link>
          <a href={SITE.phoneHref} className="mt-4 block text-center font-semibold underline underline-offset-4">{SITE.phoneDisplay}</a>
        </aside>
      </div>
    </article>
  );
}
