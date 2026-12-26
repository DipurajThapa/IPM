"use client";

import { CalendarClock, CheckCircle2, Wrench } from "lucide-react";
import { DashShell, Feed, Profile, Summary, type Event } from "@/components/kit/dash";
import { call, files, readPaper, text, useLoad } from "@/components/kit/api";
import { LINK } from "@/components/kit/look";
import { Files } from "@/components/kit/files";
import { Act, Field, Fold, PageState, RunForm, Tag, Words } from "@/components/kit/ui";
import { moment, say } from "@/components/kit/words";
import { SITE } from "@/config/site";

interface Job { id: string; request_id: string; trade: string; scope_summary: string; status: string; scheduled_start: string | null; complex_name: string; approved: boolean; bills: number; problem: string | null; priority: string | null; flat: string | null; cancel_reason: string | null }

const OPEN = ["assigned", "accepted", "scheduled", "rework"];

function JobItem({ job, reload, canAnswer }: { job: Job; reload: () => Promise<void>; canAnswer: boolean }) {
  const sendBill = async (d: FormData) => { await call(`/api/v1/work-orders/${job.id}/bill`, await readPaper(files(d, "bill")[0])); await reload(); };
  const answer = async (body: object) => { await call("/api/v1/work-orders", { action: "answer", workOrderId: job.id, ...body }); await reload(); };
  return (
    <li className="rounded-2xl bg-white p-5 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h3 className="text-xl font-bold tracking-normal">{job.scope_summary}</h3>{job.problem ? <p>{job.priority === "emergency" || job.priority === "urgent" ? <strong>{say(job.priority)}. </strong> : null}{job.problem}</p> : null}<p className="text-muted">{say(job.trade)} at {job.complex_name}{job.flat ? `, ${job.flat}` : ""}{job.scheduled_start && OPEN.includes(job.status) ? `. You are coming ${moment(job.scheduled_start)}` : ""}</p></div>
        <Tag strong={job.status === "assigned" && job.approved}>{job.status === "qa_pending" ? "Finished. Ibhan is checking" : OPEN.includes(job.status) && !job.approved ? "Owner has not approved yet" : say(job.status)}</Tag>
      </div>
      {job.status === "cancelled" && job.cancel_reason ? <p className="mt-2">Why: {job.cancel_reason}</p> : null}
      {canAnswer && OPEN.includes(job.status) && job.approved ? (
        <div className="mt-4">
          <Fold title={job.scheduled_start ? "Change the time" : "Say when you will come"} open={!job.scheduled_start}>
            <div className="max-w-sm"><RunForm button="Save the time" run={(d) => answer({ startAt: new Date(`${text(d, "when")}:00+05:30`).toISOString() })}><Field label="Day and time" name="when" type="datetime-local" required /></RunForm></div>
          </Fold>
          {job.status === "scheduled" ? <div className="mt-4"><Act label="I have finished this job" sure="Ibhan will check the work." run={() => answer({ done: true })} /></div> : null}
          <Fold title="I cannot do this job"><div className="max-w-xl"><RunForm button="Tell Ibhan" look="plain" run={(d) => answer({ declineReason: text(d, "why") })}><Words label="Why" name="why" required minLength={3} maxLength={300} /></RunForm></div></Fold>
        </div>
      ) : null}
      {job.approved && job.status !== "cancelled" ? <Files of="request" id={job.request_id} title="Photos of the problem and your work" /> : null}
      {canAnswer && job.approved && job.status !== "cancelled" ? (
        <Fold title={job.bills ? `Bill sent (${job.bills}). Send another` : "Send your bill"}>
          <div className="max-w-sm"><RunForm button="Send the bill" done="Bill sent." run={sendBill}><Field label="Photo or PDF of the bill" name="bill" type="file" accept="application/pdf,image/*" required /></RunForm></div>
        </Fold>
      ) : null}
    </li>
  );
}

function Jobs({ id, title, jobs, empty, reload, canAnswer }: { id: string; title: string; jobs: Job[]; empty: string; reload: () => Promise<void>; canAnswer: boolean }) {
  return (
    <section id={id} className="scroll-mt-4">
      <h2 className="mb-3 text-xl font-bold">{title}</h2>
      {jobs.length === 0 ? <p className="rounded-2xl bg-white p-5 text-muted shadow-card">{empty}</p> : <ul className="space-y-3">{jobs.map((j) => <JobItem key={j.id} job={j} reload={reload} canAnswer={canAnswer} />)}</ul>}
    </section>
  );
}

export function RepairerHome() {
  const { data, error, reload } = useLoad<{ workOrders: Job[]; canAnswer: boolean }>("/api/v1/work-orders");
  if (!data) return <PageState error={error} retry={() => void reload()} />;
  const open = data.workOrders.filter((j) => OPEN.includes(j.status));
  const past = data.workOrders.filter((j) => !OPEN.includes(j.status));
  const noTime = open.filter((j) => j.approved && !j.scheduled_start).length;
  const coming = open.filter((j) => j.scheduled_start).sort((a, b) => +new Date(a.scheduled_start!) - +new Date(b.scheduled_start!));
  const events: Event[] = coming.slice(0, 8).map((j) => ({ key: j.id, at: moment(j.scheduled_start!), icon: CalendarClock, title: j.complex_name, detail: j.scope_summary }));
  return (
    <DashShell title="Your jobs" label="Your jobs" aside={<Feed title="Coming up" events={events} empty="Jobs with a time appear here." />}
      menu={[{ items: [{ label: "Open jobs", icon: Wrench, count: open.length, href: "#open" }, { label: "Earlier jobs", icon: CheckCircle2, href: "#earlier" }] }]}>
      <Profile role="Repairer" figures={[["Open jobs", open.length], ["Earlier jobs", past.length], ["Bills sent", data.workOrders.reduce((sum, j) => sum + j.bills, 0)]]} />
      <Summary tiles={[
        { label: "Say when you will come", value: noTime, note: "Approved, no time yet", href: "#open" },
        { label: "Time set", value: coming.length, note: "On your calendar", href: "#open" },
        { label: "Ibhan is checking", value: past.filter((j) => j.status === "qa_pending").length, note: "You marked done", href: "#earlier" },
      ]} />
      <p className="text-muted">Someone from Ibhan opens the flat and stays while you work. Send your bill here when you finish. Call <a href={SITE.phoneHref} className={LINK}>{SITE.phoneDisplay}</a> with any question.</p>
      <Jobs id="open" title="Open jobs" jobs={open} empty="No open jobs. New ones appear here." reload={reload} canAnswer={data.canAnswer} />
      {past.length ? <Jobs id="earlier" title="Earlier jobs" jobs={past} empty="" reload={reload} canAnswer={data.canAnswer} /> : null}
    </DashShell>
  );
}
