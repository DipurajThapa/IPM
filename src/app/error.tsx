"use client";

import { BUTTON, LINK } from "@/components/kit/look";
import { SITE } from "@/config/site";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="mx-auto max-w-[1240px] px-4 py-24 sm:px-6">
      <h1 className="text-4xl font-bold">This page did not load</h1>
      <p className="mb-8 mt-4 text-lg text-muted">Try again. If it keeps happening, call <a href={SITE.phoneHref} className={LINK}>{SITE.phoneDisplay}</a>.</p>
      <button type="button" onClick={reset} className={BUTTON.main}>Try again</button>
    </div>
  );
}
