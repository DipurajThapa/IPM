"use client";

import { useState } from "react";
import { useLoad } from "@/components/kit/api";
import { BUTTON } from "@/components/kit/look";
import { Notice, Pick } from "@/components/kit/ui";

const INDIA = "Asia/Kolkata";
const dayOf = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: INDIA });
const hourOf = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: INDIA });

/** Only hours that are still free. The form gets the chosen one as `startAt`. */
export function TimePicker({ slug }: { slug: string }) {
  const { data, error, reload } = useLoad<{ times: string[] }>(`/api/v1/visits?flat=${encodeURIComponent(slug)}`);
  const [chosenDay, setDay] = useState("");
  if (error) return <div className="space-y-3"><Notice kind="err">{error}</Notice><button type="button" onClick={() => void reload()} className={BUTTON.plain}>Try again</button></div>;
  if (!data) return <p role="status" className="text-muted">Finding free times</p>;
  const days = [...new Set(data.times.map(dayOf))];
  if (days.length === 0) return <Notice kind="err">Every hour in the next two weeks is taken. Call us and we will find one.</Notice>;
  const day = days.includes(chosenDay) ? chosenDay : days[0];
  return (
    <div className="grid grid-cols-2 gap-3">
      <Pick label="Day" value={day} onChange={(e) => setDay(e.target.value)} options={days.map((d) => [d, d])} />
      <Pick key={day} label="Time" name="startAt" required options={[["", "Choose"] as const, ...data.times.filter((t) => dayOf(t) === day).map((t) => [t, hourOf(t)] as const)]} />
    </div>
  );
}
