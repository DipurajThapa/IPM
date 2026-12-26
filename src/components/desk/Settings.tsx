"use client";

import { BUTTON } from "@/components/kit/look";
import { useState } from "react";
import type { DeskLogin } from "@/lib/logins";
import { useDesk } from "@/components/desk/context";
import { flatName } from "@/components/desk/names";
import { Act, Field, Fold, Notice, Part, Pick, RunForm, Tag } from "@/components/kit/ui";
import { call, text, useLoad } from "@/components/kit/api";
import { day, moment, say, thisMonth, today, TRADES } from "@/components/kit/words";

interface Task { id: string; complex_name: string; private_unit_ref: string | null; task_type: string; due_date: string; status: string }
interface Rule { id: string; rule_key: string; version: number; value_json: Record<string, number> }
interface Sync { id: string; event_type: string; status: string; attempts: number; last_error: string | null; occurred_at: string }

const REPLY_HOURS: Record<string, number> = { emergency: 4, urgent: 24, standard: 72, preventive: 168 };

const NEW_LINK = "Open this link to set your password and sign in to Ibhan:";

/** One person who can sign in, with a new password link and removal. */
function Login({ login }: { login: DeskLogin }) {
  const { act, giveLink } = useDesk();
  async function newLink() {
    const { inviteToken } = await act<{ inviteToken: string }>("reset_login", { personId: login.personId }, "New link made. It is at the top of this page.");
    giveLink({ token: inviteToken, email: login.email, say: NEW_LINK });
  }
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <span><span className="font-semibold">{login.fullName}</span>, {login.email} {login.role === "admin" ? <Tag>{login.limited ? "Daily work" : "Manager"}</Tag> : login.role === "technician" ? <Tag>Sees jobs only</Tag> : null} {login.you ? <Tag>You</Tag> : login.active ? null : <Tag>Link sent, not used yet</Tag>}</span>
      {login.you ? null : (
        <span className="flex flex-wrap gap-2">
          {login.role === "admin" ? <Act label={login.limited ? "Make manager" : "Daily work only"} run={() => act("set_login_level", { personId: login.personId, dailyOnly: !login.limited }, "Changed.")} /> : null}
          <Act label="New password link" run={newLink} />
          <Act label="Remove" sure={`${login.fullName} is signed out and cannot sign in again.`} run={() => act("remove_login", { personId: login.personId }, "Removed.")} />
        </span>
      )}
    </li>
  );
}

function AddLogin({ organisationId, button }: { organisationId?: string; button: string }) {
  const { act, giveLink } = useDesk();
  async function add(d: FormData) {
    const phone = text(d, "phone") || undefined;
    const { inviteToken } = await act<{ inviteToken: string }>("invite_login", { fullName: text(d, "fullName"), email: text(d, "email"), phone, organisationId, dailyOnly: text(d, "level") === "daily", jobsOnly: text(d, "level") === "jobs" }, "Login link made. It is at the top of this page.");
    giveLink({ token: inviteToken, phone, email: text(d, "email"), say: NEW_LINK });
  }
  return (
    <RunForm button={button} look="plain" run={add}>
      <div className="grid gap-4 sm:grid-cols-3"><Field label="Name" name="fullName" required minLength={2} /><Field label="Email" name="email" type="email" required /><Field label="Phone" name="phone" type="tel" /></div>
      <Pick label="What they can do" name="level" className="max-w-sm" options={organisationId ? [["answer", "Answer and finish jobs"], ["jobs", "See jobs only"]] : [["daily", "Daily work"], ["manager", "Manager: also logins, repairers, settings, history"]]} />
    </RunForm>
  );
}

function Staff() {
  const { desk } = useDesk();
  return (
    <Part title="Staff">
      <p className="mb-4 max-w-[65ch] text-muted">Managers can do everything. Daily work covers flats, enquiries, visits, rent, repairs and guides. Remove a person on the day they leave.</p>
      <ul className="mb-4 divide-y divide-line">{(desk.logins ?? []).filter((l) => l.role === "admin").map((l) => <Login key={l.personId} login={l} />)}</ul>
      <Fold title="Add a staff member"><AddLogin button="Make their login link" /></Fold>
    </Part>
  );
}

function Repairers() {
  const { desk, act, post } = useDesk();
  return (
    <Part title="Repairers">
      {desk.vendors.length === 0 ? <p className="mb-4 text-muted">No repairers yet.</p> : (
        <ul className="mb-4">
          {desk.vendors.map((v) => {
            const logins = (desk.logins ?? []).filter((l) => l.scopeId === v.organisation_id);
            return (
              <li key={v.id}>
                <Fold title={`${v.name}, ${v.trades.map((t) => say(t).toLowerCase()).join(", ")}${v.has_login ? "" : ", no login"}`}>
                  <ul className="mb-4 divide-y divide-line">{logins.map((l) => <Login key={l.personId} login={l} />)}</ul>
                  <AddLogin organisationId={v.organisation_id} button={logins.length ? "Give another person a login" : "Give them a login"} />
                  <div className="mt-4"><Act label="Remove this repairer" sure="Their logins end at once and their open jobs go back to you to give to someone else." run={() => act("remove_vendor", { vendorId: v.id }, "Repairer removed.")} /></div>
                </Fold>
              </li>
            );
          })}
        </ul>
      )}
      <RunForm button="Add the repairer" run={(d) => post("/api/v1/vendors", { legalName: text(d, "name"), displayName: text(d, "name"), serviceCategories: [text(d, "trade")], coverageLocalities: ["Joka"] }, "Repairer added.")}>
        <div className="grid max-w-2xl gap-4 sm:grid-cols-2"><Field label="Name or firm" name="name" required minLength={2} maxLength={120} /><Pick label="Kind of work" name="trade" options={TRADES} /></div>
      </RunForm>
    </Part>
  );
}

function History() {
  const [rows, setRows] = useState(100);
  const { data } = useLoad<{ events: { id: string; occurred_at: string; action: string; who: string }[]; more: boolean }>(`/api/v1/admin/history?rows=${rows}`);
  return (
    <Part title="History">
      <Fold title="Who did what">
        <ul className="divide-y divide-line">{data?.events.map((e) => <li key={e.id} className="grid gap-1 py-2 text-sm sm:grid-cols-[200px_220px_1fr]"><span className="text-muted">{moment(e.occurred_at)}</span><span className="font-semibold">{e.who}</span><span>{say(e.action.replace(".", ": "))}</span></li>)}</ul>
        {data?.more ? <button type="button" className={BUTTON.plain} onClick={() => setRows((n) => n + 100)}>Show older</button> : null}
      </Fold>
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
      <ul className="mb-4 space-y-1 text-muted">{stuck.filter((o) => o.attempts > 0).slice(0, 8).map((o) => <li key={o.id}>{moment(o.occurred_at)}, tried {o.attempts} times{o.last_error ? `: ${o.last_error}` : ""}</li>)}</ul>
      <Act label="Send waiting items now" run={async () => { await call("/api/v1/admin/overview", {}); await reload(); }} />
    </Part>
  );
}

export function Settings() {
  const { desk } = useDesk();
  return <>{desk.manager ? <><Staff /><Repairers /></> : null}<PlannedChecks />{desk.manager ? <ReplyTimes /> : null}<ZohoQueue />{desk.manager ? <History /> : null}</>;
}
