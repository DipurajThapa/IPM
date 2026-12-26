import Image from "next/image";
import type { ReactNode } from "react";
import { Crumbs } from "@/components/ui/Crumbs";
import { WRAP } from "@/components/kit/site";

/** The same opening on every inner page: two equal halves, words and a photo under a gateway arch. */
export function PageHero({ path, leaf, title, intro, image, alt, children }: { path: string; leaf?: readonly [string, string]; title: string; intro: string; image: string; alt: string; children?: ReactNode }) {
  return (
    <section className="border-b border-line bg-linen">
      <div className={`${WRAP} grid items-center gap-10 py-12 lg:grid-cols-2 lg:gap-16 lg:py-16`}>
        <div className="rise text-center lg:text-left">
          <Crumbs path={path} leaf={leaf} className="mb-4 flex justify-center lg:justify-start" />
          <h1 className="text-4xl font-bold leading-tight lg:text-5xl">{title}</h1>
          <p className="mx-auto mt-5 max-w-[52ch] text-lg text-muted lg:mx-0">{intro}</p>
          {children ? <div className="mt-8 flex flex-wrap justify-center gap-3 lg:justify-start">{children}</div> : null}
        </div>
        <Image src={image} alt={alt} width={1100} height={825} priority sizes="(max-width: 1023px) 100vw, 560px" className="arch rise aspect-[4/3] w-full object-cover" />
      </div>
    </section>
  );
}
