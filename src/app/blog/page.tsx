import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { GUIDES } from "@/content/guides";

export const metadata: Metadata = {
  alternates: { canonical: "/blog" },
  title: "Guides for flat owners and renters in Joka",
  description: "Practical guides on renting out, looking after and moving into a flat in Joka, Kolkata.",
};

export default function BlogPage() {
  const [lead, ...rest] = GUIDES;
  return (
    <div className="mx-auto max-w-[1240px] px-4 py-12 sm:px-6 lg:py-20">
      <h1 className="max-w-[18ch] text-4xl font-medium leading-tight lg:text-5xl">Guides to owning and renting in Joka</h1>
      <article className="group relative mt-12 grid items-center gap-7 lg:grid-cols-[1.4fr_1fr] lg:gap-14">
        <Image src={lead.coverImage} alt={lead.coverAlt} width={1200} height={675} priority sizes="(max-width: 1023px) 100vw, 720px" className="aspect-[16/9] w-full rounded-lg object-cover" />
        <div>
          <h2 className="text-3xl font-bold leading-tight lg:text-4xl">
            <Link href={`/blog/${lead.slug}`} className="after:absolute after:inset-0 group-hover:underline">{lead.title}</Link>
          </h2>
          <p className="mt-3 text-lg text-muted">{lead.summary}</p>
        </div>
      </article>
      <div className="mt-14 grid gap-x-8 gap-y-12 border-t border-line pt-14 sm:grid-cols-2">
        {rest.map((guide) => (
          <article key={guide.slug} className="group relative">
            <Image src={guide.coverImage} alt={guide.coverAlt} width={1200} height={675} sizes="(max-width: 639px) 100vw, 600px" className="aspect-[16/9] w-full rounded-lg object-cover" />
            <h2 className="mt-5 text-2xl font-bold leading-snug">
              <Link href={`/blog/${guide.slug}`} className="after:absolute after:inset-0 group-hover:underline">{guide.title}</Link>
            </h2>
            <p className="mt-2 text-muted">{guide.summary}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
