import type { DbClient } from "@/db/client";
import { GUIDES, type Guide } from "@/content/guides";
import { recordAudit } from "@/lib/audit";
import type { StaffActor } from "@/lib/owner-onboarding";

/** The pictures a guide can use. */
export const GUIDE_IMAGES = [...new Map(GUIDES.flatMap((g) => [[g.articleImage, g.articleAlt], [g.coverImage, g.coverAlt]] as const))];

interface Row { slug: string; title: string; summary: string; body: string; image: string | null; published: boolean; published_at: string; updated_at: string }

export interface DeskGuide { slug: string; title: string; summary: string; body: string; image: string; published: boolean }

/** "## " starts a new part, a blank line a new paragraph. */
export function toSections(body: string): Guide["sections"] {
  const sections: Guide["sections"] = [{ heading: "", paragraphs: [] }];
  for (const block of body.replace(/\r/g, "").split(/\n{2,}|\n(?=## )|(?<=^## .*)\n/m)) {
    const line = block.trim();
    if (line.startsWith("## ")) sections.push({ heading: line.slice(3), paragraphs: [] });
    else if (line) sections.at(-1)!.paragraphs.push(line);
  }
  return sections.filter((s) => s.heading || s.paragraphs.length);
}

const toText = (sections: Guide["sections"]) =>
  sections.map((s) => [s.heading && `## ${s.heading}`, ...s.paragraphs].filter(Boolean).join("\n\n")).join("\n\n");

function merge(row: Row, built?: Guide): Guide {
  const picture = row.image ?? built?.articleImage ?? GUIDE_IMAGES[0][0];
  const alt = GUIDE_IMAGES.find(([src]) => src === picture)?.[1] ?? row.title;
  return {
    slug: row.slug, title: row.title, summary: row.summary, category: built?.category ?? "Guide",
    publishedAt: built?.publishedAt ?? new Date(row.published_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
    coverImage: row.image ?? built?.coverImage ?? picture, coverAlt: row.image || !built ? alt : built.coverAlt,
    articleImage: picture, articleAlt: alt, sections: toSections(row.body),
  };
}

const rows = async (db: DbClient) => (await db.query<Row>(`SELECT * FROM guide_posts ORDER BY published_at DESC`)).rows;

/** Every guide the public can read: new ones first, then the built-in ones with any changes. */
export async function publicGuides(db: DbClient): Promise<Guide[]> {
  const saved = await rows(db);
  const added = saved.filter((r) => r.published && !GUIDES.some((g) => g.slug === r.slug)).map((r) => merge(r));
  const built = GUIDES.flatMap((g) => {
    const row = saved.find((r) => r.slug === g.slug);
    if (!row) return [g];
    return row.published ? [merge(row, g)] : [];
  });
  return [...added, ...built];
}

export async function deskGuides(db: DbClient): Promise<DeskGuide[]> {
  const saved = await rows(db);
  const built = GUIDES.filter((g) => !saved.some((r) => r.slug === g.slug))
    .map((g) => ({ slug: g.slug, title: g.title, summary: g.summary, body: toText(g.sections), image: g.articleImage, published: true }));
  return [...saved.map((r) => ({ slug: r.slug, title: r.title, summary: r.summary, body: r.body, image: merge(r, GUIDES.find((g) => g.slug === r.slug)).articleImage, published: r.published })), ...built];
}

export async function saveGuide(db: DbClient, actor: StaffActor, input: { slug?: string; title: string; summary: string; body: string; image: string; published: boolean }) {
  const slug = input.slug ?? input.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
  if (!slug) throw new Error("GUIDE_TITLE_UNUSABLE");
  if (!input.slug && GUIDES.some((g) => g.slug === slug)) throw new Error("GUIDE_TITLE_TAKEN");
  // A built-in guide keeps its two own pictures unless a different one is chosen.
  const image = GUIDES.find((g) => g.slug === slug)?.articleImage === input.image ? null : input.image;
  // Only an edit may write over a saved guide, so two new ones with one title cannot swallow each other.
  // The date shown is the day it first went public, however often it is hidden and shown again.
  const saved = await db.query(
    `INSERT INTO guide_posts (slug, title, summary, body, image, published, first_published_at) VALUES ($1, $2, $3, $4, $5, $6, CASE WHEN $6 THEN NOW() END)
     ON CONFLICT (slug) DO UPDATE SET title = $2, summary = $3, body = $4, image = $5, published = $6, updated_at = NOW(),
       first_published_at = COALESCE(guide_posts.first_published_at, CASE WHEN $6 THEN NOW() END),
       published_at = COALESCE(guide_posts.first_published_at, NOW())
     WHERE $7 RETURNING slug`,
    [slug, input.title, input.summary, input.body, image, input.published, Boolean(input.slug)]
  );
  if (!saved.rows[0]) throw new Error("GUIDE_TITLE_TAKEN");
  await recordAudit(db, { actorAccountId: actor.accountId, actorRole: "admin", entityType: "guide", action: input.published ? "guide.published" : "guide.saved_hidden", correlationId: actor.correlationId, metadata: { slug } });
  return { slug };
}
