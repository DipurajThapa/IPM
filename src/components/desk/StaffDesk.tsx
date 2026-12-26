"use client";

import { useCallback, useState } from "react";
import { BookOpen, Building2, CalendarDays, Inbox, LayoutDashboard, Settings as Cog, Users } from "lucide-react";
import { DashShell, Feed } from "@/components/kit/dash";
import { DeskProvider, useDesk } from "@/components/desk/context";
import { Blog } from "@/components/desk/Blog";
import { Enquiries } from "@/components/desk/Enquiries";
import { Flats } from "@/components/desk/Flats";
import { People } from "@/components/desk/People";
import { LinkToSend } from "@/components/desk/LinkToSend";
import { RenterVisits } from "@/components/desk/RenterVisits";
import { Settings } from "@/components/desk/Settings";
import { Today } from "@/components/desk/Today";
import { BUTTON, LINK } from "@/components/kit/look";
import { Notice } from "@/components/kit/ui";
import { moment } from "@/components/kit/words";

type Tab = "Today" | "Enquiries" | "Flats" | "Renter visits" | "People" | "Blog" | "Settings";
const SCREENS: Record<Tab, (props: { go: (t: Tab) => void }) => React.ReactNode> = { Today, Enquiries, Flats, "Renter visits": RenterVisits, People, Blog, Settings };
const ICONS = { Today: LayoutDashboard, Enquiries: Inbox, Flats: Building2, "Renter visits": CalendarDays, People: Users, Blog: BookOpen, Settings: Cog };
const GROUPS: [string, Tab[]][] = [["Daily work", ["Today", "Enquiries", "Flats", "Renter visits"]], ["Records", ["People", "Blog", "Settings"]]];

function Screen({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  const { desk, notice, stale, link, giveLink, openFlat, showOlder, flatId, clearNotice } = useDesk();
  const [now] = useState(() => Date.now());
  const booked = desk.visits.filter((v) => v.status === "scheduled");
  const count: Partial<Record<Tab, number>> = {
    Enquiries: desk.leads.filter((l) => l.status === "submitted").length,
    "Renter visits": booked.length,
  };
  const go = (t: Tab) => { if (t === "Flats") openFlat(null); clearNotice(); window.scrollTo(0, 0); setTab(t); };
  const menu = GROUPS.map(([title, tabs]) => ({ title, items: tabs.map((t) => ({ label: t, icon: ICONS[t], count: count[t], active: tab === t, onClick: () => go(t) })) }));
  const coming = booked.filter((v) => +new Date(v.start_at) > now).sort((a, b) => +new Date(a.start_at) - +new Date(b.start_at)).slice(0, 8);
  const Current = SCREENS[tab];
  // Plain lists sit on one card. The other screens draw their own.
  const boxed = tab === "Enquiries" || tab === "Renter visits" || tab === "People" || (tab === "Flats" && !desk.flats.some((f) => f.id === flatId));
  return (
    <DashShell title="Staff desk" label="Staff desk" menu={menu}
      aside={tab === "Today" ? <Feed title="Visits coming up" empty="No visits are booked." events={coming.map((v) => ({ key: v.id, at: moment(v.start_at), icon: CalendarDays, title: v.full_name ?? "No name", detail: v.title }))} /> : null}>
      <div className="sticky top-2 z-20 space-y-3 empty:hidden">
        {notice ? <Notice kind="ok">{notice}</Notice> : null}
        {link ? <div className="space-y-2"><LinkToSend {...link} /><button type="button" className={LINK} onClick={() => giveLink(null)}>I have sent it. Hide the link</button></div> : null}
        {stale ? <Notice kind="err">This page may be out of date. {stale}</Notice> : null}
      </div>
      {!boxed ? <Current go={go} /> : <div className="rounded-2xl bg-white p-5 pt-0 shadow-card"><div className="pt-px"><Current go={go} /></div></div>}
      {desk.more && tab !== "Settings" && tab !== "Blog" ? <div><p className="mb-2 text-muted">Only the newest records are shown.</p><button type="button" className={BUTTON.plain} onClick={showOlder}>Show older records</button></div> : null}
    </DashShell>
  );
}

export function StaffDesk() {
  const [tab, setTab] = useState<Tab>("Today");
  const showFlats = useCallback(() => setTab("Flats"), []);
  return <DeskProvider onOpenFlat={showFlats}><Screen tab={tab} setTab={setTab} /></DeskProvider>;
}
