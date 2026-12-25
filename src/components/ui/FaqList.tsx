import type { Faq } from "@/content/faqs";

export function FaqList({ items }: { items: Faq[] }) {
  return (
    <div className="border-t border-line">
      {items.map((item) => (
        <details key={item.q} className="group border-b border-line">
          <summary className="flex min-h-[64px] cursor-pointer list-none items-center justify-between gap-6 py-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
            {item.q}
            <span aria-hidden="true" className="text-2xl font-normal leading-none text-roof group-open:rotate-45">+</span>
          </summary>
          <p className="max-w-[65ch] pb-6 text-muted">{item.a}</p>
        </details>
      ))}
    </div>
  );
}
