"use client";

import { createContext, useContext } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Mail, Phone, type LucideIcon } from "lucide-react";
import { SignOut } from "@/components/account/SignOut";

export interface Me { name: string; email: string | null; phone: string | null }
const MeContext = createContext<Me>({ name: "", email: null, phone: null });
export function MeProvider({ me, children }: { me: Me; children: React.ReactNode }) {
  return <MeContext.Provider value={me}>{children}</MeContext.Provider>;
}

export interface MenuItem { label: string; icon: LucideIcon; count?: number; active?: boolean; href?: string; onClick?: () => void }
export interface MenuGroup { title?: string; items: MenuItem[] }

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");

function Initials({ name, className }: { name: string; className: string }) {
  return <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-full bg-leaf font-bold text-pine ${className}`}>{initials(name)}</span>;
}

function MenuEntry({ item }: { item: MenuItem }) {
  const Icon = item.icon;
  const look = `flex min-h-[44px] w-full items-center gap-3 whitespace-nowrap rounded-full py-1 pl-1.5 pr-4 text-left text-sm font-semibold ${item.active ? "bg-pine text-white" : "text-ink hover:bg-white max-lg:bg-white"}`;
  const inside = (
    <>
      <span aria-hidden="true" className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${item.active ? "bg-white/15" : "bg-white text-pine shadow-card max-lg:bg-leaf max-lg:shadow-none"}`}><Icon className="h-4 w-4" /></span>
      <span className="flex-1">{item.label}</span>
      {item.count ? <span className={`rounded-full px-2 text-xs font-bold leading-5 ${item.active ? "bg-white text-pine" : "bg-[#F7E8D2] text-ink"}`}>{item.count}</span> : null}
    </>
  );
  return item.href
    ? <a href={item.href} className={look}>{inside}</a>
    : <button type="button" onClick={item.onClick} aria-current={item.active ? "page" : undefined} className={look}>{inside}</button>;
}

/** The frame every signed-in page shares: menu on the left, work in the middle, recent events on the right. */
export function DashShell({ title, label, menu, aside, children }: { title: string; label: string; menu: MenuGroup[]; aside?: React.ReactNode; children: React.ReactNode }) {
  const me = useContext(MeContext);
  return (
    <div className="dash min-h-screen bg-[#EEF0F6] lg:flex">
      <div className="flex flex-col gap-3 px-4 pt-3 max-lg:contents lg:sticky lg:top-0 lg:h-screen lg:w-[264px] lg:shrink-0 lg:overflow-y-auto lg:py-6">
        <div className="flex items-center justify-between gap-3 max-lg:px-4 max-lg:pt-3">
          <Link href="/" className="shrink-0"><Image src="/brand/Ibhan_Brand_Asset_Pack_v1.0/01-logo/svg/ibhan_logo_light.svg" alt="Ibhan Property Management" width={1237} height={567} priority className="h-12 w-auto" /></Link>
          <div className="lg:hidden"><SignOut /></div>
        </div>
        <nav aria-label={label} className="flex gap-2 overflow-x-auto pb-1 max-lg:sticky max-lg:top-0 max-lg:z-20 max-lg:bg-[#EEF0F6] max-lg:px-4 max-lg:py-2 lg:mt-4 lg:flex-col lg:gap-4 lg:overflow-visible lg:pb-0">
          {menu.map((group, i) => (
            <div key={group.title ?? i} className="flex gap-2 lg:flex-col lg:gap-1">
              {group.title ? <p className="px-2 text-sm font-semibold text-muted max-lg:hidden">{group.title}</p> : null}
              {group.items.map((item) => <MenuEntry key={item.label} item={item} />)}
            </div>
          ))}
        </nav>
        <div className="mt-auto hidden rounded-2xl bg-white p-3 shadow-card lg:block">
          <div className="mb-3 flex items-center gap-3">
            <Initials name={me.name} className="h-10 w-10 text-sm" />
            <span className="min-w-0"><span className="block truncate font-semibold">{me.name}</span><span className="block truncate text-sm text-muted">{me.email ?? me.phone}</span></span>
          </div>
          <SignOut />
        </div>
      </div>
      <div className="min-w-0 flex-1 px-4 pb-16 pt-5 lg:pt-7">
        <h1 className="mb-4 text-3xl font-bold">{title}</h1>
        <div className={aside ? "grid items-start gap-4 2xl:grid-cols-[minmax(0,1fr)_320px] min-[1180px]:grid-cols-[minmax(0,1fr)_290px]" : ""}>
          <div className="min-w-0 space-y-4">{children}</div>
          {aside}
        </div>
      </div>
    </div>
  );
}

const BARS = ["bg-[#8F98E0]", "bg-brass", "bg-[#8A9DB0]", "bg-[#C9CDE0]"];
export function Profile({ role, figures }: { role: string; figures: (readonly [string, React.ReactNode])[] }) {
  const me = useContext(MeContext);
  return (
    <section aria-label="Your details" className="rounded-2xl bg-white p-5 shadow-card">
      <div className="flex flex-wrap items-center gap-4">
        <Initials name={me.name} className="h-20 w-20 text-2xl" />
        <div className="min-w-0 flex-1">
          <p className="text-xl font-bold">{me.name}</p>
          <p className="text-muted">{role}</p>
          <p className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
            {me.phone ? <span className="flex items-center gap-2"><Phone className="h-4 w-4 text-muted" aria-hidden="true" />{me.phone}</span> : null}
            {me.email ? <span className="flex items-center gap-2"><Mail className="h-4 w-4 text-muted" aria-hidden="true" />{me.email}</span> : null}
          </p>
        </div>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-x-1 gap-y-4 sm:flex">
        {figures.map(([name, value], i) => (
          <div key={name} className="flex-1">
            <dt className="text-sm text-muted">{name}</dt>
            <dd className="mt-1 text-xl font-bold">{value}</dd>
            <span aria-hidden="true" className={`mt-2 block h-1 rounded-full ${BARS[i % BARS.length]}`} />
          </div>
        ))}
      </dl>
    </section>
  );
}

export interface Tile { label: string; value: React.ReactNode; note: string; href?: string; onClick?: () => void }
const TONES = ["bg-[#DFE3FA]", "bg-[#F7E8D2]", "bg-[#DCE4EC]"];
export function Summary({ tiles }: { tiles: Tile[] }) {
  return (
    <section aria-label="Summary" className="grid gap-3 sm:grid-cols-3">
      {tiles.map((t, i) => {
        const look = `flex min-h-[92px] sm:min-h-[128px] flex-col justify-between gap-3 rounded-2xl p-4 text-left text-ink hover:brightness-95 ${TONES[i % TONES.length]}`;
        const inside = (
          <>
            <span className="flex items-start justify-between gap-2"><span className="font-bold">{t.label}</span><ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" /></span>
            <span className="flex items-end justify-between gap-2"><span className="text-sm">{t.note}</span><span className="rounded-full bg-white/60 px-3 py-1 text-lg font-bold">{t.value}</span></span>
          </>
        );
        return t.href
          ? <a key={t.label} href={t.href} className={look}>{inside}</a>
          : <button key={t.label} type="button" onClick={t.onClick} className={look}>{inside}</button>;
      })}
    </section>
  );
}

export interface Event { key: string; at: string; icon: LucideIcon; title: string; detail: string }
export function Feed({ title, events, empty }: { title: string; events: Event[]; empty: string }) {
  return (
    <aside aria-label={title} className="rounded-2xl bg-white p-4 shadow-card">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      {events.length === 0 ? <p className="text-muted">{empty}</p> : (
        <ul className="space-y-3">
          {events.map(({ key, at, icon: Icon, title: name, detail }) => (
            <li key={key} className="flex gap-3">
              <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-leaf text-pine"><Icon className="h-4 w-4" /></span>
              <span className="min-w-0 flex-1 rounded-xl border border-line p-3">
                <span className="block font-semibold">{name}</span>
                <span className="line-clamp-2 block text-sm text-muted">{detail}</span>
                <span className="mt-1 block text-xs text-muted">{at}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
