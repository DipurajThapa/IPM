import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PortalGuard } from "@/components/layout/PortalGuard";
import { rupees } from "@/components/rentals/ListingCard";
import { ListingView } from "@/components/rentals/ListingView";
import { getDb } from "@/db/client";
import { getListingPreview } from "@/lib/rentals";

export const metadata: Metadata = { title: "Listing preview", robots: { index: false } };

async function Preview({ id }: { id: string }) {
  if (!z.string().uuid().safeParse(id).success) notFound();
  const listing = await getListingPreview(await getDb(), id);
  if (!listing) notFound();
  const live = listing.publication_state === "published";
  return (
    <ListingView
      listing={listing}
      top={<p role="status" className="my-3 rounded-md bg-[#FAF2EA] px-4 py-3 font-semibold text-[#7A4B0E]">{live ? "This flat is on the site. Renters see this page." : "Only staff can see this page. The flat is not on the site."}</p>}
      aside={
        <div className="rounded-lg bg-pine p-6 text-white sm:p-8">
          <p className="text-4xl font-bold tracking-tight">{rupees(listing.monthly_rent_paise)} <span className="text-lg font-normal text-white/80">a month</span></p>
          <p className="mt-4 text-white/80">Renters book a visit and apply here.</p>
        </div>
      }
    />
  );
}

export default async function PreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PortalGuard allowedRoles={["admin"]} portalTitle="Listing preview"><Preview id={id} /></PortalGuard>;
}
