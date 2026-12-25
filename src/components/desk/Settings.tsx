"use client";

import { useDesk } from "@/components/desk/context";
import { flatName } from "@/components/desk/names";
import { TRADES } from "@/components/desk/RepairsPart";
import { Act, Field, Fold, Notice, Part, Pick, RunForm, Tag } from "@/components/kit/ui";
import { call, text, useLoad } from "@/components/kit/api";
import { day, moment, say, thisMonth, today } from "@/components/kit/words";

interface Task { id: string; complex_name: string; private_unit_ref: string | null; task_type: string; due_date: string; status: string }
interface Rule { id: string; rule_key: string; version: number; value_json: Record<string, number> }
interface Sync { id: string; event_type: string; status: string; attempts: number; last_error: string | null; occurred_at: string }

const REPLY_HOURS: Record<string, number> = { emergency: 4, urgent: 24, standard: 72, preventive: 168 };

function Repairers() {
  const { desk, post, giveLink } = useDesk();
  async function login(d: FormData, scopeId: string) {
    const phone = text(d, "phone") || undefined;
    const { rawToken } = await post<{ rawToken: string }>("/api/v1/admin/invitations", { fullName: text(d, "fullName"), email: text(d, "email"), phone, role: "vendor_manager", scopeType: "organisation", scopeId }, "Login link made. It is at the top of this page.");
    giveLink({ token: rawToken, phone, say: "Open this link to set your password. You will see the jobs Ibhan sends you:" });
  }
  return (
    <Part title="Repairers">
      {desk.vendors.length === 0 ? <p className="mb-4 text-muted">No repairers yet.</p> : (
        <ul className="mb-4">
          {desk.vendors.map((v) => (
            <li key={v.id}>
              <Fold title={`${v.name}, ${v.trades.map((t) => say(t).toLowerCase()).join(", ")}${v.has_login ? "" : ", no login"}`}>
                <RunForm button={v.has_login ? "Give another person a login" : "Give them a login"} look="plain" run={(d) => login(d, v.organisation_id)}>
                  <div className="grid gap-4 sm:grid-cols-3"><Field label="Name" name="fullName" required minLength={2} /><Field label="Email" name="email" type="email" required /><Field label="Phone" name="phone" type="tel" /></div>
                </RunForm>
              </Fold>
            </li>
          ))}
        </ul>
      )}
      <RunForm button="Add the repairer" run={(d) => post("/api/v1/vendors", { legalName: text(d, "name"), displayName: text(d, "name"), serviceCategories: [text(d, "trade")], coverageLocalities: ["Joka"] }, "Repairer added.")}>
        <div className="grid max-w-2xl gap-4 sm:grid-cols-2"><Field label="Name or firm" name="name" required minLength={2} maxLength={120} /><Pick label="Kind of work" name="trade" options={TRADES} /></div>
      </RunForm>
    </Part>
  );
}

function PlannedChecks() {
  const { desk } = useDesk();
  const { data, error, reload } = useLoad<{ tasks: Task[] }>("/api/v1/preventive");
  const send = async (body: object) => { await call("/api/v1/preventive", body); await reload(); };
  return (
    <Part title="Planned checks">
      <p className="mb-4 max-w-[65ch] text-muted">One-off jobs with a date, such as a water tank clean or an AC service. Regular visits show up under Today by themselves.</p>
      {error ? <Notice kind="err">{error}</Notice> : null}
      <ul className="mb-4 divide-y divide-line">
        {(data?.tasks ?? []).map((t) => (
          <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <span><span className="font-semibold">{say(t.task_type)}</span> at {[t.private_unit_ref, t.complex_name].filter(Boolean).join(", ")}, by {day(t.due_date)}</span>
            {t.status === "completed" ? <Tag>Done</Tag> : <Act label="Mark as done" run={() => send({ action: "complete", taskId: t.id })} />}
          </li>
        ))}
      </ul>
      {desk.flats.length ? (
        <RunForm button="Add the check" done="Added." run={(d) => send({ action: "create", propertyId: text(d, "flat"), taskType: text(d, "what"), periodKey: `${thisMonth()}-${text(d, "due")}`, dueDate: text(d, "due") })}>
          <div className="grid gap-4 sm:grid-cols-3"><Pick label="Flat" name="flat" options={desk.flats.map((f) => [f.id, flatName(f)])} /><Field label="What" name="what" required minLength={2} maxLength={80} placeholder="Water tank clean" /><Field label="By" name="due" type="date" min={today()} required /></div>
        </RunForm>
      ) : null}
    </Part>
  );
}

function ReplyTimes() {
  const { data, error, reload } = useLoad<{ rules: Rule[] }>("/api/v1/admin/rules");
  const current = data?.rules.filter((r) => r.rule_key === "sla_hours_by_priority").sort((a, b) => b.version - a.version)[0]?.value_json ?? REPLY_HOURS;
  if (!data) return <Part title="Time to deal with a repair">{error ? <Notice kind="err">{error}</Notice> : <p>Loading</p>}</Part>;
  const save = async (d: FormData) => {
    await call("/api/v1/admin/rules", { ruleKey: "sla_hours_by_priority", valueJson: Object.fromEntries(Object.keys(REPLY_HOURS).map((k) => [k, Number(d.get(k))])) });
    await reload();
  };
  return (
    <Part title="Time to deal with a repair">
      <RunForm button="Save these hours" done="Hours saved." run={save}>
        <div className="grid gap-4 sm:grid-cols-4">{Object.keys(REPLY_HOURS).map((k) => <Field key={k} label={`${k === "preventive" ? "Planned check" : say(k)}, hours`} name={k} type="number" min={1} max={2000} required defaultValue={current[k]} />)}</div>
      </RunForm>
    </Part>
  );
}

function ZohoQueue() {
  const { desk } = useDesk();
  const { data, error, reload } = useLoad<{ outbox: Sync[] }>("/api/v1/admin/overview");
  const stuck = (data?.outbox ?? []).filter((o) => o.status !== "succeeded" && o.event_type !== "notification.send");
  return (
    <Part title="Zoho CRM">
      {error ? <Notice kind="err">{error}</Notice> : <p className="mb-4">{desk.crmConnected ? "Connected." : "Not connected. Enquiries wait here safely until the Zoho keys are added to the server."} {stuck.length ? `${stuck.length} waiting to go across.` : "Nothing is waiting."}</p>}
      <ul className="mb-4 space-y-1 text-muted">{stuck.slice(0, 8).map((o) => <li key={o.id}>{moment(o.occurred_at)}, tried {o.attempts} times{o.last_error ? `: ${o.last_error}` : ""}</li>)}</ul>
      <Act label="Send waiting items now" run={async () => { await call("/api/v1/admin/overview", {}); await reload(); }} />
    </Part>
  );
}

export function Settings() {
  return <><Repairers /><PlannedChecks /><ReplyTimes /><ZohoQueue /></>;
}
