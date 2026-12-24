import type { Metadata } from "next";
import { ManageVisit } from "@/components/visits/ManageVisit";

export const metadata: Metadata = { title: "Your visit", robots: { index: false }, referrer: "no-referrer" };

export default function VisitPage() {
  return (
    <div className="mx-auto max-w-[680px] px-4 py-14 sm:px-6 lg:py-20">
      <h1 className="mb-8 text-4xl font-bold">Your visit</h1>
      <ManageVisit />
    </div>
  );
}
