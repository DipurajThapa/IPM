import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="mx-auto max-w-[1240px] px-4 py-24 sm:px-6">
      <h1 className="max-w-[20ch] text-4xl font-bold leading-[1.1] lg:text-5xl">This page is gone, or the flat has been rented</h1>
      <p className="mt-4 text-lg text-muted">See what is free now, or tell us what you were looking for.</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/rentals" className="inline-flex min-h-[50px] items-center rounded-full bg-ink px-6 font-semibold text-white">See flats for rent</Link>
        <Link href="/contact" className="inline-flex min-h-[50px] items-center rounded-full border border-ink/30 px-6 font-semibold">Contact Ibhan</Link>
      </div>
    </div>
  );
}
