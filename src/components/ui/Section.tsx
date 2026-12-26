import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { SECTION } from "@/components/kit/site";

/** The four windows from the logo's house. It marks the start of every section. */
export const Windows = () => (
  <span aria-hidden="true" className="windows mx-auto mb-5 grid w-fit grid-cols-2 gap-[3px]">
    {[0, 1, 2, 3].map((i) => <span key={i} className="h-[7px] w-[7px] bg-brass" />)}
  </span>
);

/** `action` sits at the top right on wide screens, and under the lead where there is no room beside the title. */
export function Section({ title, lead, action, dark = false, id, children }: { title?: string; lead?: string; action?: ReactNode; dark?: boolean; id?: string; children: ReactNode }) {
  return (
    <section id={id} className={`scroll-mt-20 lg:scroll-mt-[88px] ${dark ? "bg-gradient-to-br from-pine to-ink text-white" : ""}`}>
      <div className={SECTION}>
        {title ? (
          <header className="reveal relative mb-12 text-center">
            <Windows />
            <h2 className="mx-auto max-w-[24ch] text-3xl font-bold leading-tight lg:text-4xl">{title}</h2>
            {lead ? <p className={`mx-auto mt-4 max-w-[62ch] lg:text-lg ${dark ? "text-white/80" : "text-muted"}`}>{lead}</p> : null}
            {action ? <div className="mt-6 xl:absolute xl:right-0 xl:top-9 xl:mt-0">{action}</div> : null}
          </header>
        ) : null}
        {children}
      </div>
    </section>
  );
}

export const IconTile = ({ icon: Icon }: { icon: LucideIcon }) => (
  <span className="icon-tile flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-pine text-white">
    <Icon className="h-6 w-6" strokeWidth={1.6} aria-hidden="true" />
  </span>
);

/** Every boxed item on the public pages: icon, title, words, then anything to do. Lifts only when it can be clicked. */
export function InfoCard({ icon, title, text, clickable = false, children }: { icon: LucideIcon; title: string; text?: ReactNode; clickable?: boolean; children?: ReactNode }) {
  return (
    <article className={`card reveal relative flex h-full flex-col items-center p-7 text-center ${clickable ? "card-hover" : ""}`}>
      <IconTile icon={icon} />
      <h3 className="mt-5 text-lg font-bold">{title}</h3>
      {text ? <p className="mt-3 text-sm text-muted">{text}</p> : null}
      {children ? <div className={`flex w-full flex-col items-center gap-3 pt-6 ${text ? "mt-auto" : ""}`}>{children}</div> : null}
    </article>
  );
}
