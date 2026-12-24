"use client";

import { useState } from "react";
import { flatTodos } from "@/lib/desk-todos";
import { useDesk } from "@/components/desk/context";
import { FlatPanel } from "@/components/desk/FlatPanel";
import { flatName } from "@/components/desk/names";
import { FlatFields, OfferForm, readFlat } from "@/components/desk/OfferForm";
import { Field, Fold, Notice, RunForm, Tag } from "@/components/kit/ui";
import { call } from "@/components/kit/api";
import { rupees, say } from "@/components/kit/words";

function AddFlat() {
  const { post, openFlat } = useDesk();
  async function add(data: FormData) {
    const { newComplex, newComplexAddress, unit, ...flat } = readFlat(data);
    const complexId = flat.complexId ?? (await call<{ complexId: string }>("/api/v1/complexes", { name: newComplex, locality: "Joka", addressLine: newComplexAddress })).complexId;
    const { propertyId } = await post<{ propertyId: string }>("/api/v1/properties", { ...flat, complexId, privateUnitRef: unit }, "Flat added.");
    openFlat(propertyId);
  }
  return <RunForm button="Add the flat" run={add}><FlatFields /></RunForm>;
}

export function Flats() {
  const { desk, flatId, openFlat } = useDesk();
  const [find, setFind] = useState("");
  const open = desk.flats.find((f) => f.id === flatId);
  if (open) return <FlatPanel key={open.id} flat={open} back={() => openFlat(null)} />;

  const wanted = find.trim().toLowerCase();
  const shown = desk.flats.filter((f) => !wanted || [flatName(f), f.owner?.full_name, f.tenancy?.tenant_name, f.listing?.headline].join(" ").toLowerCase().includes(wanted));
  return (
    <div className="mt-6">
      <Field label="Find a flat" type="search" placeholder="Unit, complex, owner or tenant" value={find} onChange={(e) => setFind(e.target.value)} className="max-w-md" />
      {flatId ? <div className="mt-4"><Notice kind="err">That flat is no longer on the list.</Notice></div> : null}
      {shown.length === 0 ? <p className="mt-8 text-lg text-muted">{wanted ? "No flat matches." : "No flats yet. Add the first one below."}</p> : (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {shown.map((f) => (
            <li key={f.id}>
              <button type="button" onClick={() => openFlat(f.id)} className="grid min-h-[72px] w-full gap-1 py-4 text-left hover:bg-leaf sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.5fr)_170px] sm:items-center sm:gap-5 sm:px-3">
                <span><span className="block font-semibold">{flatName(f)}</span><span className="text-muted">{f.bhk} BHK, {say(f.furnishing).toLowerCase()}</span></span>
                <span className="text-muted">{f.owner?.full_name ?? "No owner yet"}</span>
                <span>{flatTodos(f).find((t) => !t.waiting)?.text ?? "Nothing to do"}</span>
                <span><Tag>{f.listing?.publication_state === "published" ? `On the site, ${rupees(f.listing.monthly_rent_paise)}` : say(f.occupancy_status)}</Tag></span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-10">
        <Fold title="Add a flat and send the owner an offer"><OfferForm /></Fold>
        <Fold title="Add a flat on its own"><AddFlat /></Fold>
      </div>
    </div>
  );
}
