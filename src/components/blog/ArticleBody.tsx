import Link from "next/link";
import type { ReactNode } from "react";
import type { Guide } from "@/content/guides";

// One pair of brackets may sit inside an address. Only site pages, web addresses and email links are allowed.
const LINK_PATTERN = /\[([^\]]+)\]\(((?:\/(?![/\\])|https?:\/\/|mailto:)(?:[^()\s]|\([^()\s]*\))*)\)/g;
const BULLET_PATTERN = /^[•-]\s+/;
const LINK_CLASS =
  "font-medium text-pine underline decoration-brass underline-offset-4 hover:decoration-pine";

/** Turns [words](/page) into a link; everything else stays plain text. */
function withLinks(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const match of text.matchAll(LINK_PATTERN)) {
    const [whole, label, href] = match;
    parts.push(text.slice(cursor, match.index));
    parts.push(
      <Link key={match.index} href={href} className={LINK_CLASS}>
        {label}
      </Link>
    );
    cursor = match.index + whole.length;
  }
  parts.push(text.slice(cursor));
  return parts;
}

/** Groups neighbouring "• item" lines so they become one real list. */
function groupBlocks(paragraphs: string[]): Array<string | string[]> {
  const blocks: Array<string | string[]> = [];
  for (const line of paragraphs.flatMap((text) => text.split(/\n(?=[•-]\s)|(?<=^[•-]\s.*)\n/m))) {
    if (!BULLET_PATTERN.test(line)) {
      blocks.push(line);
      continue;
    }
    const item = line.replace(BULLET_PATTERN, "");
    const previous = blocks.at(-1);
    if (Array.isArray(previous)) previous.push(item);
    else blocks.push([item]);
  }
  return blocks;
}

export function ArticleBody({ sections }: { sections: Guide["sections"] }) {
  return (
    <div className="space-y-10 text-lg leading-[1.7]">
      {sections.map((section, index) => (
        <section key={index} className="space-y-4">
          {section.heading && (
            <h2 className="text-2xl font-bold leading-snug">
              {section.heading}
            </h2>
          )}
          {groupBlocks(section.paragraphs).map((block, blockIndex) =>
            Array.isArray(block) ? (
              <ul key={blockIndex} className="list-disc space-y-2 pl-6 marker:text-pine">
                {block.map((item) => (
                  <li key={item}>{withLinks(item)}</li>
                ))}
              </ul>
            ) : (
              <p key={blockIndex}>{withLinks(block)}</p>
            )
          )}
        </section>
      ))}
    </div>
  );
}
