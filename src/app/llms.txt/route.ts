import { PAGE_GROUPS } from "@/config/pages";
import { COMPLEXES, SITE, siteUrl } from "@/config/site";
import { OWNER_FAQS, RENTER_FAQS } from "@/content/faqs";
import { getDb } from "@/db/client";
import { publicGuides } from "@/lib/guides";

/** A plain-text summary for AI tools, built from the same lists as the pages so it cannot drift from them. */
export const dynamic = "force-dynamic";

export async function GET() {
  const guides = await publicGuides(await getDb());
  const link = (path: string, name: string) => `- [${name}](${siteUrl()}${path})`;
  const body = [
    "# Ibhan Property Management",
    "",
    `> Flats for rent and rental property management in the gated communities of Joka, Kolkata 700104: ${COMPLEXES.join(", ")} and nearby. For flat owners (local, outstation and NRI) and renters.`,
    "",
    `Phone and WhatsApp: ${SITE.phoneDisplay}. Email: ${SITE.email}. Office: ${SITE.address}. Hours: ${SITE.hours}.`,
    ...PAGE_GROUPS.flatMap((g) => ["", `## ${g.title}`, "", ...g.links.map(([path, name]) => link(path, name))]),
    "", "## Guides", "", ...guides.map((g) => `${link(`/blog/${g.slug}`, g.title)}: ${g.summary}`),
    "", "## Questions and answers", "", ...[...OWNER_FAQS, ...RENTER_FAQS].flatMap((f) => [`### ${f.q}`, "", f.a, ""]),
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
