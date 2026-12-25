import { Plus } from "lucide-react";
import type { Faq } from "@/content/faqs";

/** Questions as expanding cards, two equal columns on wide screens. */
export function FaqList({ items }: { items: Faq[] }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {items.map((item) => (
        <details key={item.q} className="card group px-5">
          <summary className="flex min-h-[72px] cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold [&::-webkit-details-marker]:hidden">
            {item.q}
            <Plus aria-hidden="true" className="h-5 w-5 shrink-0 text-roof transition-transform group-open:rotate-45" />
          </summary>
          <p className="pb-6 text-muted">{item.a}</p>
        </details>
      ))}
    </div>
  );
}
