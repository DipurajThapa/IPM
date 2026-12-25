import type { Metadata } from "next";
import Link from "next/link";
import { BUTTON, LINK } from "@/components/kit/look";

export const metadata: Metadata = { title: "Register as an owner or renter", alternates: { canonical: "/register" } };

export default function RegisterPage() {
  return (
    <div className="mx-auto max-w-[1000px] px-4 py-14 sm:px-6 lg:py-20">
      <h1 className="max-w-[16ch] text-4xl font-medium leading-tight lg:text-5xl">Choose your journey in Joka</h1>
      <div className="mt-12 grid md:grid-cols-[1.3fr_1fr]">
        <section className="rounded-t-lg bg-pine p-7 text-white sm:p-10 md:rounded-l-lg md:rounded-tr-none">
          <h2 className="text-3xl font-bold">I own a flat</h2>
          <p className="mt-3 text-lg text-white/80">Tell us about it. We call you, see the flat and send a written offer with a link to set up your login.</p>
          <Link href="/rent-out" className={`mt-7 ${BUTTON.brass}`}>Tell us about your flat</Link>
          <p className="mt-5"><Link href="/property-management" className="font-semibold underline underline-offset-4">See what we do</Link></p>
        </section>
        <section className="rounded-b-lg bg-linen p-7 sm:p-10 md:rounded-r-lg md:rounded-bl-none">
          <h2 className="text-3xl font-bold">I need a home</h2>
          <p className="mt-3 text-lg text-muted">You can visit and apply without a login. You get one when you move in.</p>
          <Link href="/rentals" className={`mt-7 ${BUTTON.main}`}>See flats for rent</Link>
          <p className="mt-5"><Link href="/rentals#tell-us" className={LINK}>Tell us what you need</Link></p>
        </section>
      </div>
      <p className="mt-10 text-lg">Got a link from Ibhan? Open it to choose your password. Already have one? <Link href="/account" className={LINK}>Sign in</Link>. Do repairs? <Link href="/vendor-registration" className={LINK}>Work with us</Link>.</p>
    </div>
  );
}
