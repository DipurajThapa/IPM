import type { DbClient } from "@/db/client";
import type { Amenity } from "@/config/amenities";
import { recordAudit } from "@/lib/audit";
import { requireNoPrivateDetail } from "@/lib/listing-privacy";
import type { StaffActor } from "@/lib/owner-onboarding";

export interface ListingEdit {
  listingId: string; expectedVersion: number; headline: string; description: string; monthlyRentPaise: number; securityDepositPaise: number;
  availableFrom: string; amenities: Amenity[]; bhk: number; carpetAreaSqft?: number; furnishing: "unfurnished" | "semi_furnished" | "fully_furnished";
}

const audit = (tx: DbClient, actor: Partial<StaffActor> & { correlationId: string }, propertyId: string, listingId: string, action: string) =>
  recordAudit(tx, {
    actorAccountId: actor.accountId, actorRole: actor.accountId ? "admin" : "system", scopeType: "property", scopeId: propertyId,
    entityType: "listing", entityId: listingId, action, correlationId: actor.correlationId,
  });

/** Saves changes. A new rent or deposit takes the flat off the site until the owner agrees to it. */
export async function editListing(db: DbClient, actor: StaffActor, input: ListingEdit): Promise<{ needsOwner: boolean }> {
  return db.transaction(async (tx) => {
    const cur = await tx.query<{ property_id: string; monthly_rent_paise: string; security_deposit_paise: string; owner_decision: string | null; version: number }>(
      `SELECT property_id, monthly_rent_paise, security_deposit_paise, owner_decision, version FROM listings
       WHERE id = $1 AND publication_state IN ('draft', 'published', 'paused', 'withdrawn') FOR UPDATE`,
      [input.listingId]
    );
    const old = cur.rows[0];
    if (!old) throw new Error("NOT_OPEN");
    if (old.version !== input.expectedVersion) throw new Error("VERSION_CONFLICT");
    await requireNoPrivateDetail(tx, old.property_id, [input.headline, input.description]);

    const newPrice = Number(old.monthly_rent_paise) !== input.monthlyRentPaise || Number(old.security_deposit_paise) !== input.securityDepositPaise;
    const needsOwner = newPrice && old.owner_decision !== null;
    await tx.query(
      `UPDATE listings SET headline = $2, description = $3, monthly_rent_paise = $4, security_deposit_paise = $5, available_from = $6::date, amenities = $7,
         publication_state = CASE WHEN $8::boolean THEN 'draft' ELSE publication_state END,
         owner_decision = CASE WHEN $8::boolean THEN NULL ELSE owner_decision END,
         sent_to_owner_at = CASE WHEN $8::boolean THEN NULL ELSE sent_to_owner_at END,
         version = version + 1, revision = revision + 1, updated_at = NOW()
       WHERE id = $1`,
      [input.listingId, input.headline.trim(), input.description.trim(), input.monthlyRentPaise, input.securityDepositPaise, input.availableFrom, input.amenities, needsOwner]
    );
    await tx.query(
      `UPDATE properties SET bhk = $2, carpet_area_sqft = $3, furnishing = $4, version = version + 1, updated_at = NOW() WHERE id = $1`,
      [old.property_id, input.bhk, input.carpetAreaSqft ?? null, input.furnishing]
    );
    await audit(tx, actor, old.property_id, input.listingId, "listing.edited");
    return { needsOwner };
  });
}

const MOVES = {
  pause: { from: ["published"], to: "paused" },
  withdraw: { from: ["draft", "published", "paused"], to: "withdrawn" },
  reopen: { from: ["withdrawn"], to: "draft" },
} as const;

/** Takes a flat off the site for a while, for good, or brings a withdrawn one back as a draft. */
export async function moveListing(db: DbClient, actor: StaffActor, input: { listingId: string; move: keyof typeof MOVES }): Promise<void> {
  const { from, to } = MOVES[input.move];
  await db.transaction(async (tx) => {
    const res = await tx.query<{ property_id: string }>(
      `UPDATE listings SET publication_state = $2, version = version + 1, updated_at = NOW()
       WHERE id = $1 AND publication_state = ANY($3::text[]) RETURNING property_id`,
      [input.listingId, to, from]
    );
    if (!res.rows[0]) throw new Error("NOT_OPEN");
    await audit(tx, actor, res.rows[0].property_id, input.listingId, `listing.${to}`);
  });
}

export async function changePhoto(db: DbClient, actor: StaffActor, input: { listingId: string; photoId: string; change: "remove" | "cover" }): Promise<void> {
  await db.transaction(async (tx) => {
    const set = input.change === "remove"
      ? "deleted_at = NOW()"
      : "sort_order = (SELECT COALESCE(MIN(sort_order), 0) - 1 FROM documents WHERE owner_entity_type = 'listing' AND owner_entity_id = $2)";
    const res = await tx.query(
      `UPDATE documents SET ${set} WHERE id = $1 AND owner_entity_type = 'listing' AND owner_entity_id = $2 AND deleted_at IS NULL RETURNING id`,
      [input.photoId, input.listingId]
    );
    if (!res.rows[0]) throw new Error("NOT_OPEN");
    const flat = await tx.query<{ property_id: string }>(`SELECT property_id FROM listings WHERE id = $1`, [input.listingId]);
    await audit(tx, actor, flat.rows[0].property_id, input.listingId, `listing.photo_${input.change}`);
  });
}

/** Staff checked today that the flat is still free at this rent. */
export async function confirmListing(db: DbClient, actor: StaffActor, input: { listingId: string }): Promise<void> {
  const res = await db.query<{ property_id: string }>(
    `UPDATE listings SET last_verified_at = NOW(), updated_at = NOW() WHERE id = $1 AND publication_state = 'published' RETURNING property_id`,
    [input.listingId]
  );
  if (!res.rows[0]) throw new Error("NOT_OPEN");
  await audit(db, actor, res.rows[0].property_id, input.listingId, "listing.confirmed");
}

/** Frees flats whose hold ran out before the tenant moved in. Safe to run again. */
export async function releaseExpiredReservations(db: DbClient): Promise<number> {
  const due = await db.query<{ id: string }>(
    `SELECT a.id FROM applications a WHERE a.status = 'accepted' AND a.reservation_expires_at < NOW()
       AND NOT EXISTS (SELECT 1 FROM tenancies t WHERE t.application_id = a.id)`
  );
  for (const { id } of due.rows) await releaseReservation(db, { correlationId: `hold-ended:${id}` }, { applicationId: id });
  return due.rows.length;
}

/** The accepted applicant backed out. The flat goes back to where it can be shown again. */
export async function releaseReservation(db: DbClient, actor: Partial<StaffActor> & { correlationId: string }, input: { applicationId: string }): Promise<void> {
  await db.transaction(async (tx) => {
    const app = await tx.query<{ property_id: string; listing_id: string }>(
      `UPDATE applications SET status = 'withdrawn', reservation_expires_at = NULL, version = version + 1, updated_at = NOW()
       WHERE id = $1 AND status = 'accepted' AND NOT EXISTS (SELECT 1 FROM tenancies t WHERE t.application_id = $1) RETURNING property_id, listing_id`,
      [input.applicationId]
    );
    const row = app.rows[0];
    if (!row) throw new Error("NOT_OPEN");
    await tx.query(`UPDATE listings SET publication_state = 'paused', reserved_until = NULL, version = version + 1, updated_at = NOW() WHERE id = $1 AND publication_state = 'reserved'`, [row.listing_id]);
    await tx.query(`UPDATE properties SET occupancy_status = 'ready', version = version + 1, updated_at = NOW() WHERE id = $1 AND occupancy_status = 'reserved'`, [row.property_id]);
    await audit(tx, actor, row.property_id, row.listing_id, "listing.reservation_released");
  });
}

