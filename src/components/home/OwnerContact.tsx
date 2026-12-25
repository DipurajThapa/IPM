import { OwnerRequestForm } from "@/components/forms/OwnerRequestForm";
import { COMPLEXES, OWNER_MESSAGE, SITE, whatsappLink } from "@/config/site";

/** Closing section on every owner page: what happens next, and the form. */
export function OwnerContact() {
  return (
    <section id="manage-my-flat" className="scroll-mt-20 bg-pine text-white lg:scroll-mt-[88px]">
      <div className="mx-auto grid max-w-[1240px] gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.1fr] lg:gap-20 lg:py-24">
        <div>
          <h2 className="text-4xl font-bold leading-[1.1] lg:text-5xl">Let us manage your property</h2>
          <p className="mt-5 max-w-[46ch] text-lg text-white/80">
            Send four answers. We call you, look at the flat, and give you the fee and the full list of work in writing.
            You decide after that.
          </p>
          <dl className="mt-9 space-y-5 text-lg">
            <div>
              <dt className="text-[15px] text-white/70">Call</dt>
              <dd><a href={SITE.phoneHref} className="text-2xl font-bold hover:underline">{SITE.phoneDisplay}</a></dd>
            </div>
            <div>
              <dt className="text-[15px] text-white/70">Write</dt>
              <dd>
                <a href={whatsappLink(OWNER_MESSAGE)} className="font-semibold underline underline-offset-4">WhatsApp</a>
                {" or "}
                <a href={`mailto:${SITE.email}`} className="font-semibold underline underline-offset-4">{SITE.email}</a>
              </dd>
            </div>
            <div>
              <dt className="text-[15px] text-white/70">Where we work</dt>
              <dd>{COMPLEXES.join(", ")} and the rest of Joka</dd>
            </div>
          </dl>
        </div>
        <OwnerRequestForm />
      </div>
    </section>
  );
}
