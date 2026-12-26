"use client";

import { SITE } from "@/config/site";
import { call, files, text } from "@/components/kit/api";
import { LINK } from "@/components/kit/look";
import { Pick, RunForm, Words } from "@/components/kit/ui";
import { say } from "@/components/kit/words";
import { FileField, sendFiles } from "@/components/kit/files";

const KINDS = ["plumbing", "electrical", "carpentry", "appliance", "painting", "cleaning"].map((k) => [k, say(k)] as const);

export function ReportProblem({ propertyId, tenancyId, done }: { propertyId: string; tenancyId?: string; done: () => Promise<void> }) {
  const send = async (d: FormData) => {
    const { requestId } = await call<{ requestId: string }>("/api/v1/requests", { propertyId, tenancyId, category: text(d, "category"), priority: text(d, "priority"), description: text(d, "description") });
    await sendFiles("request", requestId, files(d, "files"));
    await done();
  };
  return (
    <RunForm button="Send to Ibhan" run={send} done="We have it. You can follow it on this page.">
      <p>Water pouring, sparks or a gas smell? Shut it off if you safely can and call <a href={SITE.phoneHref} className={LINK}>{SITE.phoneDisplay}</a>.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Pick label="Kind of problem" name="category" options={KINDS} />
        <Pick label="How soon" name="priority" options={[["standard", "It can wait a few days"], ["urgent", "It is urgent"], ["emergency", "It is an emergency"]]} />
      </div>
      <Words label="What is wrong" name="description" required minLength={5} maxLength={1000} placeholder="The kitchen tap drips all night." />
      <FileField label="Photos of the problem, if you have them" />
    </RunForm>
  );
}
