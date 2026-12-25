"use client";

import Link from "next/link";
import { useState } from "react";
import { AMENITIES } from "@/config/amenities";
import type { FlatFile, FlatListing } from "@/lib/flats";
import { useDesk } from "@/components/desk/context";
import { OwnerSaid } from "@/components/desk/OwnerSaid";
import { BUTTON } from "@/components/kit/look";
import { Act, Facts, Field, Fold, Notice, Pick, RunForm, Tag, Words } from "@/components/kit/ui";
import { files, paise, saveFiles, text } from "@/components/kit/api";
import { day, rupees, say, today, visits } from "@/components/kit/words";

const LISTINGS = "/api/v1/admin/listings";

function ListingFields({ l }: { l?: FlatListing }) {
  return (
    <>
      <Field label="Headline" name="headline" required minLength={5} maxLength={160} defaultValue={l?.headline} placeholder="Bright 2 BHK with a balcony near Joka metro" hint="Leave out the unit number, names and phone numbers" />
      <Words label="About the flat" name="description" rows={5} required minLength={10} maxLength={2000} defaultValue={l?.description} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Rent a month, ₹" name="rent" type="number" min={1} step="any" required defaultValue={l ? Number(l.monthly_rent_paise) / 100 : undefined} />
        <Field label="Deposit, ₹" name="deposit" type="number" min={0} step="any" required defaultValue={l ? Number(l.security_deposit_paise) / 100 : undefined} />
        <Field label="Free from" name="from" type="date" required defaultValue={l?.available_from ?? today()} />
      </div>
      <fieldset>
        <legend className="text-[15px] font-semibold">What the flat and complex have</legend>
        <div className="mt-2 grid grid-cols-2 gap-x-4 sm:grid-cols-3 lg:grid-cols-4">
          {Object.entries(AMENITIES).map(([key, name]) => (
            <label key={key} className="flex min-h-[44px] items-center gap-2.5"><input type="checkbox" name="amenities" value={key} defaultChecked={l?.amenities.includes(key)} className="h-5 w-5 shrink-0 accent-roof" />{name}</label>
          ))}
        </div>
      </fieldset>
    </>
  );
}

const readListing = (d: FormData) => ({
  headline: text(d, "headline"), description: text(d, "description"), monthlyRentPaise: paise(d, "rent"), securityDepositPaise: paise(d, "deposit"),
  availableFrom: text(d, "from"), amenities: d.getAll("amenities").map(String),
});

/** Marks photos as on their way, so the listing is not sent to the owner without them. */
type Uploading = (work: () => Promise<void>) => Promise<void>;

function NewListing({ flat, uploading }: { flat: FlatFile; uploading: Uploading }) {
  const { post, reload } = useDesk();
  const save = (d: FormData) => uploading(async () => {
    const listing = readListing(d);
    const publicSlug = `${listing.headline.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80)}-${crypto.randomUUID().slice(0, 6)}`;
    const { listingId } = await post<{ listingId: string }>(LISTINGS, { action: "create", propertyId: flat.id, publicSlug, ...listing }, "Draft saved. Only staff can see it.");
    await saveFiles("public_listing_media", listingId, files(d, "photos"));
    await reload();
  });
  return (
    <RunForm button="Save as a draft" run={save}>
      <ListingFields />
      <Field label="Photos of this flat" name="photos" type="file" accept="image/*" multiple hint="Shown to everyone. No faces, door numbers or papers in the picture." />
    </RunForm>
  );
}

function Edit({ flat, l, saved }: { flat: FlatFile; l: FlatListing; saved: () => void }) {
  const { act } = useDesk();
  // The version staff started from. If a colleague saves first, this save is refused instead of wiping their work.
  const [expectedVersion] = useState(l.version);
  async function save(d: FormData) {
    await act("edit_listing", { listingId: l.id, expectedVersion, ...readListing(d), bhk: Number(d.get("bhk")), carpetAreaSqft: Number(d.get("area")) || undefined, furnishing: text(d, "furnishing") },
      (r: { needsOwner: boolean }) => (r.needsOwner ? "Saved. The owner has to approve the change, so send it to them again." : "Listing saved."));
    saved();
  }
  return (
    <RunForm button="Save changes" run={save}>
      <ListingFields l={l} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Pick label="Size" name="bhk" defaultValue={flat.bhk} options={[1, 2, 3, 4, 5].map((n) => [n, `${n} BHK`])} />
        <Field label="Carpet area, sq ft" name="area" type="number" min={1} defaultValue={flat.carpet_area_sqft ?? undefined} />
        <Pick label="Furnishing" name="furnishing" defaultValue={flat.furnishing} options={["unfurnished", "semi_furnished", "fully_furnished"].map((k) => [k, say(k)])} />
      </div>
    </RunForm>
  );
}

function Photos({ l, saved, uploading }: { l: FlatListing; saved: () => void; uploading: Uploading }) {
  const { act, reload } = useDesk();
  const change = async (photoId: string, what: "remove" | "cover") => { await act("change_photo", { listingId: l.id, photoId, change: what }, what === "cover" ? "That photo now comes first." : "Photo removed."); saved(); };
  return (
    <>
      {l.sent_to_owner_at ? <p className="mb-4 text-muted">The owner approves the photos too. After a change here, send the listing to them again.</p> : null}
      <ul className="mb-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {l.photo_ids.map((id, i) => (
          <li key={id}>
            {/* eslint-disable-next-line @next/next/no-img-element -- served by our own document store */}
            <img src={`/api/v1/documents/${id}`} alt={`Listing photo ${i + 1}`} width={400} height={300} loading="lazy" className="aspect-[4/3] w-full rounded-md object-cover" />
            <div className="mt-2 flex flex-wrap gap-2">
              {i ? <Act label="Show first" run={() => change(id, "cover")} /> : <span className="self-center px-1 font-semibold">Shown first</span>}
              <Act label="Remove" sure="It leaves the listing at once." run={() => change(id, "remove")} />
            </div>
          </li>
        ))}
      </ul>
      <RunForm button="Add photos" look="plain" done="Photos added." run={(d) => uploading(async () => { await saveFiles("public_listing_media", l.id, files(d, "photos")); await reload(); saved(); })}>
        <Field label="More photos" name="photos" type="file" accept="image/*" multiple required />
      </RunForm>
    </>
  );
}

function Moves({ l, saved, busy, ready }: { l: FlatListing; saved: () => void; busy: boolean; ready: boolean }) {
  const { act, post } = useDesk();
  const then = async (step: Promise<unknown>) => { await step; saved(); };
  const move = (m: string, done: string) => then(act("move_listing", { listingId: l.id, move: m }, done));
  const s = l.publication_state;
  return (
    <div className="mt-6 flex flex-wrap items-start gap-2">
      <a href={`/admin/preview/${l.id}`} target="_blank" className={BUTTON.plain}>Preview</a>
      {s === "draft" && !(l.sent_to_owner_at && !l.owner_decision) && l.owner_decision !== "approved" ? (busy ? <p className="self-center">Photos are uploading. You can send it once they are in.</p> : <Act look="main" label="Send to the owner" run={() => then(act("send_to_owner", { target: "listing", id: l.id }, "Sent to the owner."))} />) : null}
      {(s === "draft" || s === "paused") && l.owner_decision === "approved" ? <Act look="brass" label="Publish" run={() => then(post(LISTINGS, { action: "publish", listingId: l.id }, "Published. Renters can see it now."))} /> : null}
      {s === "published" ? <Act look="main" label="Still free at this rent" run={() => then(act("confirm_listing", { listingId: l.id }, "Checked today."))} /> : null}
      {s === "published" ? <Act label="Pause" sure="It leaves the site until you publish it again. Booked visits stay booked." run={() => move("pause", "Paused.")} /> : null}
      {["draft", "published", "paused"].includes(s) ? <Act label="Take off the site" sure="You can open it again later as a draft." run={() => move("withdraw", "Taken off the site.")} /> : null}
      {s === "withdrawn" ? <Act label="Open as a draft" run={() => move("reopen", "Opened as a draft.")} /> : null}
      {s === "let" && !ready ? <p className="self-center">To list it again, first record a visit that finds the flat ready.</p> : null}
      {s === "let" && ready ? <Act look="main" label="List it again" run={() => move("reopen", "Opened as a draft with the same words and photos. Check them, then send it to the owner.")} /> : null}
    </div>
  );
}

export function ListingPart({ flat }: { flat: FlatFile }) {
  const [saves, setSaves] = useState(0);
  const saved = () => setSaves((n) => n + 1);
  const [busy, setBusy] = useState(false);
  const uploading: Uploading = async (work) => {
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  };
  const l = flat.listing;
  if (!l || (flat.tenancy && l.publication_state === "let")) return flat.tenancy ? <p className="text-muted">The flat is rented, so there is no listing.</p> : <Fold title="Write the listing" open={flat.readiness_status === "ready"}><NewListing flat={flat} uploading={uploading} /></Fold>;
  const s = l.publication_state;
  const fixed = s === "reserved" || s === "let";
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3"><p className="text-lg font-semibold">{l.headline}</p><Tag>{say(s)}</Tag></div>
      {l.owner_decision === "declined" ? <div className="mb-4"><Notice kind="err">The owner said no.{l.owner_note ? ` They wrote: ${l.owner_note}` : ""}</Notice></div> : null}
      <Facts rows={[["Rent", `${rupees(l.monthly_rent_paise)} a month`], ["Deposit", rupees(l.security_deposit_paise)], ["Free from", day(l.available_from)], ["Visits", visits(l.visits_booked, l.visits_done)], ["Last checked", l.last_verified_at ? day(l.last_verified_at) : "Not published yet"], ["Photos", l.photo_ids.length || "None yet"]]} />
      {s === "published" ? <p className="mt-4"><Link href={`/rentals/${l.public_slug}`} target="_blank" className="font-semibold text-pine underline underline-offset-4">See it on the site</Link></p> : null}
      <Moves l={l} saved={saved} busy={busy} ready={flat.readiness_status === "ready"} />
      {s === "draft" && l.sent_to_owner_at && !l.owner_decision ? <OwnerSaid target="listing" id={l.id} version={l.version} after={saved} /> : null}
      <div className="mt-6">
        {fixed ? null : <Fold title="Edit the listing"><Edit key={`${l.id}-${saves}`} flat={flat} l={l} saved={saved} /></Fold>}
        {fixed ? null : <Fold title={`Photos (${l.photo_ids.length})`} open={l.photo_ids.length === 0}><Photos l={l} saved={saved} uploading={uploading} /></Fold>}
      </div>
    </>
  );
}
