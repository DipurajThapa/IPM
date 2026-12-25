"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { VisitView } from "@/lib/visits";
import { call, messageOf, text, usePrivateKey } from "@/components/kit/api";
import { BUTTON, LINK } from "@/components/kit/look";
import { Act, Fold, Notice, RunForm } from "@/components/kit/ui";
import { calendarFile } from "@/components/visits/BookedVisit";
import { TimePicker } from "@/components/visits/TimePicker";
import { SITE } from "@/config/site";
import { visitTimeText } from "@/lib/visit-times";

const ENDED: Record<string, string> = { cancelled: "This visit is cancelled", attended: "You have seen this flat", missed: "This visit was missed" };

export function ManageVisit() {
  const token = usePrivateKey();
  const [visit, setVisit] = useState<VisitView | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [now] = useState(() => Date.now());
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!token) return;
    call<{ visit: VisitView }>("/api/v1/visits", { action: "show", token }).then((r) => setVisit(r.visit), (err) => setError(messageOf(err)));
  }, [token]);

  async function change(body: object, done: string) {
    const r = await call<{ visit: VisitView }>("/api/v1/visits", { token, ...body });
    setVisit(r.visit);
    setNotice(done);
  }

  if (token === "") return <Notice kind="err">Part of the link is missing. Open the full link you saved, or call {SITE.phoneDisplay}.</Notice>;
  if (error) return <Notice kind="err">{error}</Notice>;
  if (!visit) return <p role="status" className="text-lg text-muted">Loading</p>;
  const open = visit.status === "scheduled" && new Date(visit.startAt).getTime() > now;
  return (
    <div>
      {notice ? <div className="mb-6"><Notice kind="ok">{notice}</Notice></div> : null}
      <h2 className="text-2xl font-bold">{ENDED[visit.status] ?? visitTimeText(visit.startAt)}</h2>
      <p className="mt-1 text-lg">{visit.title}{open ? "" : `, ${visitTimeText(visit.startAt)}`}</p>
      {visit.slug ? <p className="mt-3"><Link href={`/rentals/${visit.slug}`} className={LINK}>See the flat</Link></p> : <p className="mt-3 text-muted">This flat is not on the site at the moment. Call us before you travel.</p>}
      {open ? (
        <>
          <p className="mt-6 text-muted">Someone from Ibhan meets you there. Running late? Call <a href={SITE.phoneHref} className={LINK}>{SITE.phoneDisplay}</a>.</p>
          <div className="mb-8 mt-5 flex flex-wrap items-start gap-2">
            <a href={calendarFile(visit)} download="ibhan-visit.ics" className={BUTTON.plain}>Add to calendar</a>
            <Act label="Cancel the visit" sure="Someone else can then take this hour." run={() => change({ action: "cancel" }, "Your visit is cancelled.")} />
          </div>
          {visit.slug ? (
            <Fold title="Move to another time">
              <RunForm button="Move the visit" run={(d) => change({ action: "move", startAt: text(d, "startAt") }, "Your visit has moved.").catch((err) => { setRound((n) => n + 1); throw err; })}>
                <TimePicker key={`${visit.startAt}-${round}`} slug={visit.slug} />
              </RunForm>
            </Fold>
          ) : null}
        </>
      ) : <div className="mt-8"><Link href="/rentals" className={BUTTON.main}>See flats for rent</Link></div>}
    </div>
  );
}
