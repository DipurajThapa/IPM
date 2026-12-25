import Image from "next/image";
import { OwnerRequestForm } from "@/components/forms/OwnerRequestForm";
import { WRAP } from "@/components/kit/site";
import { COMPLEXES, OWNER_MESSAGE, SITE, whatsappLink } from "@/config/site";

/** Closing section on every owner page: what happens next, and the form, over a photograph. */
export function OwnerContact() {
  return (
    <section id="manage-my-flat" className="relative scroll-mt-20 text-white lg:scroll-mt-[88px]">
      <Image src="/images/blog-society-entry.webp" alt="Landscaped entrance gate of a gated apartment community" fill sizes="100vw" className="object-cover" />
      <div className="absolute inset-0 bg-ink/70" />
      <div className={`${WRAP} relative grid gap-10 py-16 lg:grid-cols-[1fr_1.1fr] lg:gap-20 lg:py-24`}>
        <div>
          <h2 className="text-3xl font-medium leading-tight lg:text-5xl">Let us manage your property</h2>
          <p className="mt-5 max-w-[46ch] text-lg text-white/90">
            Give your name and phone number. The rest is optional, one tap each. We call you, look at the flat and put the
            fee and the work in writing. You decide after that.
          </p>
          <dl className="mt-9 space-y-5">
            <div>
              <dt className="text-sm text-white/80">Call</dt>
              <dd><a href={SITE.phoneHref} className="text-2xl font-semibold hover:underline">{SITE.phoneDisplay}</a></dd>
            </div>
            <div>
              <dt className="text-sm text-white/80">Write</dt>
              <dd>
                <a href={whatsappLink(OWNER_MESSAGE)} className="font-semibold underline underline-offset-4">WhatsApp</a>
                {" or "}
                <a href={`mailto:${SITE.email}`} className="font-semibold underline underline-offset-4">{SITE.email}</a>
              </dd>
            </div>
            <div>
              <dt className="text-sm text-white/80">Where we work</dt>
              <dd>{COMPLEXES.join(", ")} and the rest of Joka</dd>
            </div>
          </dl>
        </div>
        <div className="text-ink"><OwnerRequestForm /></div>
      </div>
    </section>
  );
}
