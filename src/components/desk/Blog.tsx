"use client";

import { GUIDES } from "@/content/guides";
import type { DeskGuide } from "@/lib/guides";
import { useDesk } from "@/components/desk/context";
import { LINK } from "@/components/kit/look";
import { Field, Fold, Part, Pick, RunForm, Tag, Words } from "@/components/kit/ui";
import { text } from "@/components/kit/api";

const PICTURES = [...new Set(GUIDES.flatMap((g) => [g.articleImage, g.coverImage]))]
  .map((src) => [src, src.slice(src.lastIndexOf("/") + 1, src.lastIndexOf(".")).replace(/-/g, " ")] as const);

function GuideForm({ guide }: { guide?: DeskGuide }) {
  const { act } = useDesk();
  const save = (d: FormData) => act("save_guide", { slug: guide?.slug, title: text(d, "title"), summary: text(d, "summary"), body: text(d, "body"), image: text(d, "image"), published: text(d, "show") === "yes" }, "Guide saved.");
  return (
    <RunForm button="Save the guide" run={save}>
      <Field label="Title" name="title" required minLength={5} maxLength={120} defaultValue={guide?.title} />
      <Words label="One or two lines about it" name="summary" required minLength={10} maxLength={300} defaultValue={guide?.summary} />
      <Words label="The guide. Leave a blank line between paragraphs. Start a heading with ## and a list line with -" name="body" required minLength={40} maxLength={20000} rows={14} defaultValue={guide?.body} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Pick label="Picture" name="image" options={PICTURES} defaultValue={guide?.image} />
        <Pick label="On the website" name="show" options={[["yes", "Show it"], ["no", "Keep it hidden"]]} defaultValue={guide && !guide.published ? "no" : "yes"} />
      </div>
    </RunForm>
  );
}

export function Blog() {
  const { desk } = useDesk();
  return (
    <Part title="Guides">
      <Fold title="Write a new guide"><GuideForm /></Fold>
      {(desk.guides ?? []).map((g) => (
        <Fold key={g.slug} title={g.published ? g.title : `${g.title} (hidden)`}>
          <p className="mb-4">{g.published ? <a href={`/blog/${g.slug}`} target="_blank" rel="noopener noreferrer" className={LINK}>See it on the site</a> : <Tag>Hidden from the site</Tag>}</p>
          <GuideForm guide={g} />
        </Fold>
      ))}
    </Part>
  );
}
