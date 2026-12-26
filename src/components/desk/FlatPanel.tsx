"use client";

import { useEffect } from "react";
import { useDesk } from "@/components/desk/context";
import { flatTodos, type FlatPart } from "@/lib/desk-todos";
import type { FlatFile } from "@/lib/flats";
import { ApplicantsPart } from "@/components/desk/ApplicantsPart";
import { InspectionsPart } from "@/components/desk/InspectionsPart";
import { ListingPart } from "@/components/desk/ListingPart";
import { flatName } from "@/components/desk/names";
import { OwnerPart } from "@/components/desk/OwnerPart";
import { RepairsPart } from "@/components/desk/RepairsPart";
import { ReportsPart } from "@/components/desk/ReportsPart";
import { TenantPart } from "@/components/desk/TenantPart";
import { LINK } from "@/components/kit/look";
import { Part, Tag } from "@/components/kit/ui";
import { say } from "@/components/kit/words";

const PARTS: [FlatPart, string, (p: { flat: FlatFile }) => React.ReactNode][] = [
  ["owner", "Owner, agreement and keys", OwnerPart],
  ["visits", "Our visits to the flat", InspectionsPart],
  ["listing", "Listing", ListingPart],
  ["applicants", "Applicants", ApplicantsPart],
  ["tenant", "Tenant and rent", TenantPart],
  ["repairs", "Repairs", RepairsPart],
  ["reports", "Monthly reports", ReportsPart],
];

const jump = (part: FlatPart) => {
  const el = document.getElementById(part);
  el?.scrollIntoView();
  el?.focus({ preventScroll: true });
};

export function FlatPanel({ flat, back }: { flat: FlatFile; back: () => void }) {
  const { part } = useDesk();
  useEffect(() => { if (part) jump(part); }, [part]);
  const todos = flatTodos(flat);
  return (
    <div className="mt-4">
      <button type="button" onClick={back} className={`min-h-[44px] ${LINK}`}>All flats</button>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h2 className="text-3xl font-bold">{flatName(flat)}</h2>
        <Tag>{say(flat.occupancy_status)}</Tag>
      </div>
      <p className="mt-1 text-muted">{flat.bhk} BHK, {say(flat.furnishing).toLowerCase()}{flat.carpet_area_sqft ? `, ${flat.carpet_area_sqft} sq ft` : ""}{flat.block_tower ? `, tower ${flat.block_tower}` : ""}</p>
      <div className="mt-6 rounded-lg bg-leaf p-5">
        <h3 className="font-bold">What to do next</h3>
        {todos.length === 0 ? <p className="mt-1">Nothing. This flat is up to date.</p> : (
          <ul className="mt-1">
            {todos.map((t, i) => <li key={i}><button type="button" onClick={() => jump(t.part)} className={`min-h-[40px] text-left ${t.waiting ? "text-muted" : LINK}`}>{t.text}</button></li>)}
          </ul>
        )}
      </div>
      <div className="mt-4">
        {PARTS.map(([id, title, Body]) => <Part key={id} id={id} title={title}><Body flat={flat} /></Part>)}
      </div>
    </div>
  );
}
