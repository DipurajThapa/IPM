import Image from "next/image";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import type { GUIDES } from "@/content/guides";

/** Guide cards, used on the home page and the guides page. */
export function GuideGrid({ guides }: { guides: typeof GUIDES }) {
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {guides.map((guide) => (
        <article key={guide.slug} className="card card-hover reveal group relative overflow-hidden">
          <Image src={guide.coverImage} alt={guide.coverAlt} width={800} height={500} sizes="(max-width: 639px) 100vw, 380px" className="aspect-[16/10] w-full object-cover" />
          <div className="p-6 text-center">
            <h3 className="text-lg font-medium leading-snug">
              <Link href={`/blog/${guide.slug}`} className="after:absolute after:inset-0 group-hover:underline">{guide.title}</Link>
            </h3>
            <p className="mt-2 line-clamp-3 text-[15px] text-muted">{guide.summary}</p>
            <p aria-hidden="true" className="mt-4 flex items-center justify-center gap-2 text-sm font-semibold text-pine"><BookOpen className="h-4 w-4" />Read the guide</p>
          </div>
        </article>
      ))}
    </div>
  );
}
