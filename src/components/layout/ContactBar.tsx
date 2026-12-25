"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle, Phone } from "lucide-react";
import { isPrivatePath, OWNER_MESSAGE, RENTER_MESSAGE, SITE, whatsappLink } from "@/config/site";

/** Fixed call and WhatsApp bar on phones, where most visitors decide to get in touch. */
export function ContactBar() {
  const pathname = usePathname();
  if (isPrivatePath(pathname)) return null;
  const renting = pathname.startsWith("/rentals");
  const flatPage = /^\/rentals\/[^/]+$/.test(pathname);

  return (
    <div className="contact-bar fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-line bg-white p-2.5 lg:hidden">
      <a
        href={SITE.phoneHref}
        className="flex min-h-[48px] grow items-center justify-center gap-1.5 whitespace-nowrap px-2 rounded-full border border-ink/25 text-sm sm:text-[15px] font-semibold"
      >
        <Phone className="h-4 w-4 shrink-0" aria-hidden="true" /> Call
      </a>
      <a
        href={whatsappLink(renting ? RENTER_MESSAGE : OWNER_MESSAGE)}
        className="flex min-h-[48px] grow items-center justify-center gap-1.5 whitespace-nowrap px-2 rounded-full border border-ink/25 text-sm sm:text-[15px] font-semibold"
      >
        <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" /> WhatsApp
      </a>
      {flatPage ? (
        <a href="#book-visit" className="flex min-h-[48px] grow items-center justify-center whitespace-nowrap rounded-full bg-ink px-2 text-sm sm:text-[15px] font-semibold text-white">
          Book a visit
        </a>
      ) : null}
      {renting ? null : (
        <Link
          href="/#manage-my-flat"
          className="flex min-h-[48px] grow items-center justify-center whitespace-nowrap rounded-full border border-ink/25 px-2 text-sm sm:text-[15px] font-semibold"
        >
          Manage my flat
        </Link>
      )}
    </div>
  );
}
