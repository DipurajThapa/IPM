import type { Metadata } from "next";
import { StopOffers } from "@/components/forms/StopOffers";

export const metadata: Metadata = { title: "Stop messages about flats", robots: { index: false }, referrer: "no-referrer" };

export default function StopPage() {
  return (
    <div className="mx-auto max-w-[680px] px-4 py-14 sm:px-6 lg:py-20">
      <h1 className="mb-6 text-4xl font-bold">Stop messages about flats</h1>
      <StopOffers />
    </div>
  );
}
