"use client";

import { useCallback, useState } from "react";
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

const TABS = ["Today", "Enquiries", "Flats", "Renter visits", "People", "Blog", "Settings"] as const;
type Tab = (typeof TABS)[number];
const SCREENS: Record<Tab, () => React.ReactNode> = { Today, Enquiries, Flats, "Renter visits": RenterVisits, People, Blog, Settings };

function Screen({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  const { desk, notice, stale, link, giveLink, openFlat, showOlder } = useDesk();
  const count: Partial<Record<Tab, number>> = {
    Enquiries: desk.leads.filter((l) => l.status === "submitted").length,
    "Renter visits": desk.visits.filter((v) => v.status === "scheduled").length,
  };
  const Current = SCREENS[tab];
  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-20 pt-10 sm:px-6">
      <h1 className="text-4xl font-bold">Staff desk</h1>
      <nav aria-label="Staff desk" className="mt-6 flex flex-wrap gap-x-1 border-b border-line">
        {TABS.map((t) => (
          <button key={t} type="button" aria-current={tab === t ? "page" : undefined} onClick={() => { if (t === "Flats") openFlat(null); setTab(t); }}
            className={`min-h-[48px] shrink-0 whitespace-nowrap border-b-[3px] px-3 font-semibold sm:px-4 ${tab === t ? "border-roof text-ink" : "border-transparent text-muted hover:text-ink"}`}>
            {t}{count[t] ? ` (${count[t]})` : ""}
          </button>
        ))}
      </nav>
      <div className="mt-6 space-y-3 empty:hidden">
        {notice ? <Notice kind="ok">{notice}</Notice> : null}
        {link ? <div className="space-y-2"><LinkToSend {...link} /><button type="button" className={LINK} onClick={() => giveLink(null)}>I have sent it. Hide the link</button></div> : null}
        {stale ? <Notice kind="err">This page may be out of date. {stale}</Notice> : null}
      </div>
      <Current />
      {desk.more && tab !== "Settings" && tab !== "Blog" ? <div className="mt-8"><p className="mb-2 text-muted">Only the newest records are shown.</p><button type="button" className={BUTTON.plain} onClick={showOlder}>Show older records</button></div> : null}
    </div>
  );
}

export function StaffDesk() {
  const [tab, setTab] = useState<Tab>("Today");
  const showFlats = useCallback(() => setTab("Flats"), []);
  return <DeskProvider onOpenFlat={showFlats}><Screen tab={tab} setTab={setTab} /></DeskProvider>;
}
