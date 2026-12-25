"use client";

import { call, text, useLoad } from "@/components/kit/api";
import { LINK } from "@/components/kit/look";
import { Act, Field, Fold, PageState, RunForm, Tag, Words } from "@/components/kit/ui";
import { moment, say } from "@/components/kit/words";
import { SITE } from "@/config/site";

interface Job { id: string; trade: string; scope_summary: string; status: string; scheduled_start: string | null; complex_name: string; approved: boolean }

const OPEN = ["assigned", "accepted", "scheduled"];

function JobItem({ job, reload }: { job: Job; reload: () => Promise<void> }) {
  const answer = async (body: object) => { await call("/api/v1/work-orders", { action: "answer", workOrderId: job.id, ...body }); await reload(); };
  return (
    <li className="border-t border-line py-6 first:border-t-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-xl font-bold tracking-normal">{job.scope_summary}</h2><p className="text-muted">{say(job.trade)} at {job.complex_name}{job.scheduled_start && OPEN.includes(job.status) ? `. You are coming ${moment(job.scheduled_start)}` : ""}</p></div>
        <Tag strong={job.status === "assigned" && job.approved}>{job.status === "qa_pending" ? "Finished. Ibhan is checking" : OPEN.includes(job.status) && !job.approved ? "Owner has not approved yet" : say(job.status)}</Tag>
      </div>
      {OPEN.includes(job.status) && job.approved ? (
        <div className="mt-4">
          <Fold title={job.scheduled_start ? "Change the time" : "Say when you will come"} open={!job.scheduled_start}>
            <div className="max-w-sm"><RunForm button="Save the time" run={(d) => answer({ startAt: new Date(`${text(d, "when")}:00+05:30`).toISOString() })}><Field label="Day and time" name="when" type="datetime-local" required /></RunForm></div>
          </Fold>
          {job.status === "scheduled" ? <div className="mt-4"><Act label="I have finished this job" sure="Ibhan will check the work." run={() => answer({ done: true })} /></div> : null}
          <Fold title="I cannot do this job"><div className="max-w-xl"><RunForm button="Tell Ibhan" look="plain" run={(d) => answer({ declineReason: text(d, "why") })}><Words label="Why" name="why" required minLength={3} maxLength={300} /></RunForm></div></Fold>
        </div>
      ) : null}
    </li>
  );
}

export function RepairerHome() {
  const { data, error, reload } = useLoad<{ workOrders: Job[] }>("/api/v1/work-orders");
  if (!data) return <PageState error={error} retry={() => void reload()} />;
  return (
    <div className="mx-auto max-w-[1000px] px-4 pb-20 pt-10 sm:px-6">
      <h1 className="text-4xl font-bold">Your jobs</h1>
      <p className="mt-2 max-w-[60ch] text-muted">Someone from Ibhan opens the flat and stays while you work. Send your bill to Ibhan when you finish. Call <a href={SITE.phoneHref} className={LINK}>{SITE.phoneDisplay}</a> with any question.</p>
      {data.workOrders.length === 0 ? <p className="mt-8 text-lg">No jobs yet. New ones appear here.</p> : <ul className="mt-6">{data.workOrders.map((j) => <JobItem key={j.id} job={j} reload={reload} />)}</ul>}
    </div>
  );
}
