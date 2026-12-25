"use client";

import { useState } from "react";
import type { VisitView } from "@/lib/visits";
import { BUTTON } from "@/components/kit/look";
import { SITE } from "@/config/site";
import { visitTimeText, VISIT_LENGTH } from "@/lib/visit-times";

const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");

/** A calendar entry. The private link stays out of it, because calendars are often shared. */
export function calendarFile(v: VisitView): string {
  const start = new Date(v.startAt).getTime();
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Ibhan Property Management//Visits//EN", "BEGIN:VEVENT",
    `UID:${stamp(start)}-${v.slug ?? "visit"}@ibhan`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(start + VISIT_LENGTH)}`,
    `SUMMARY:See the ${v.title.replace(/[,;\\]/g, " ")}`, `DESCRIPTION:Ibhan Property Management ${SITE.phoneDisplay}`, "END:VEVENT", "END:VCALENDAR",
  ];
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(lines.join("\r\n"))}`;
}

export function BookedVisit({ visit, token }: { visit: VisitView; token: string }) {
  const [copied, setCopied] = useState(false);
  const path = `/visit#${token}`;
  return (
    <div role="status" className="rounded-md bg-leaf p-5">
      <p className="text-lg font-bold">Your visit is booked</p>
      <p className="mt-1">{visit.title}, {visitTimeText(visit.startAt)}.</p>
      <p className="mt-2">We will call you about where to meet. Keep your private link. You can move or cancel the visit with it.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={path} className={BUTTON.main}>Move or cancel</a>
        <button type="button" className={BUTTON.plain} onClick={() => navigator.clipboard.writeText(window.location.origin + path).then(() => setCopied(true), () => setCopied(false))}>{copied ? "Copied" : "Copy my link"}</button>
        <a href={calendarFile(visit)} download="ibhan-visit.ics" className={BUTTON.plain}>Add to calendar</a>
      </div>
    </div>
  );
}
