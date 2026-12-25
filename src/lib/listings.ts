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

/** The owner approves words, photos and price. When one changes after it was sent, the flat leaves the site until they agree again. */
async function askOwnerAgain(tx: DbClient, listingId: string): Promise<boolean> {
  const res = await tx.query(
    `UPDATE listings SET publication_state = CASE WHEN publication_state = 'withdrawn' THEN 'withdrawn' ELSE 'draft' END,
       owner_decision = NULL, owner_decided_at = NULL, owner_note = NULL, sent_to_owner_at = NULL, version = version + 1, updated_at = NOW()
     WHERE id = $1 AND sent_to_owner_at IS NOT NULL RETURNING id`,
    [listingId]
  );
  return res.rows.length > 0;
}

/** Call inside the change that adds, removes or reorders a photo. */
export async function listingPhotosChanged(tx: DbClient, listingId: string): Promise<{ propertyId: string }> {
  const res = await tx.query<{ property_id: string }>(
    `SELECT property_id FROM listings WHERE id = $1 AND publication_state IN ('draft', 'review', 'published', 'paused', 'withdrawn') FOR UPDATE`,
    [listingId]
  );
  if (!res.rows[0]) throw new Error("NOT_OPEN");
  await askOwnerAgain(tx, listingId);
  return { propertyId: res.rows[0].property_id };
}

const WORDS_AND_PRICE = `l.headline, l.description, l.monthly_rent_paise::bigint, l.security_deposit_paise::bigint, l.amenities, p.bhk, p.carpet_area_sqft, p.furnishing`;

/** Saves changes. New words or a new price go back to the owner. A new free-from date does not. */
export async function editListing(db: DbClient, actor: StaffActor, input: ListingEdit): Promise<{ needsOwner: boolean }> {
  return db.transaction(async (tx) => {
    const cur = await tx.query<{ property_id: string; version: number; same: boolean }>(
      `SELECT l.property_id, l.version,
              (${WORDS_AND_PRICE}) IS NOT DISTINCT FROM ($2::text, $3::text, $4::bigint, $5::bigint, $6::text[], $7::int, $8::int, $9::text) AS same
       FROM listings l JOIN properties p ON p.id = l.property_id
       WHERE l.id = $1 AND l.publication_state IN ('draft', 'published', 'paused', 'withdrawn') FOR UPDATE OF l`,
      [input.listingId, input.headline.trim(), input.description.trim(), input.monthlyRentPaise, input.securityDepositPaise, input.amenities, input.bhk, input.carpetAreaSqft ?? null, input.furnishing]
    );
    const old = cur.rows[0];
    if (!old) throw new Error("NOT_OPEN");
    if (old.version !== input.expectedVersion) throw new Error("VERSION_CONFLICT");
    await requireNoPrivateDetail(tx, old.property_id, [input.headline, input.description]);

    await tx.query(
      `UPDATE listings SET headline = $2, description = $3, monthly_rent_paise = $4, security_deposit_paise = $5, available_from = $6::date, amenities = $7,
         version = version + 1, revision = revision + 1, updated_at = NOW()
       WHERE id = $1`,
      [input.listingId, input.headline.trim(), input.description.trim(), input.monthlyRentPaise, input.securityDepositPaise, input.availableFrom, input.amenities]
    );
    await tx.query(
      `UPDATE properties SET bhk = $2, carpet_area_sqft = $3, furnishing = $4, version = version + 1, updated_at = NOW() WHERE id = $1`,
      [old.property_id, input.bhk, input.carpetAreaSqft ?? null, input.furnishing]
    );
    const needsOwner = !old.same && (await askOwnerAgain(tx, input.listingId));
    await audit(tx, actor, old.property_id, input.listingId, "listing.edited");
    return { needsOwner };
  });
}

const MOVES = {
  pause: { from: ["published"], to: "paused" },
  withdraw: { from: ["draft", "published", "paused"], to: "withdrawn" },
  reopen: { from: ["withdrawn", "let"], to: "draft" },
} as const;

/** Takes a flat off the site for a while, for good, or brings an earlier one back as a draft. After a tenancy the owner is asked again. */
export async function moveListing(db: DbClient, actor: StaffActor, input: { listingId: string; move: keyof typeof MOVES }): Promise<void> {
  const { from, to } = MOVES[input.move];
  await db.transaction(async (tx) => {
    const old = await tx.query<{ publication_state: string }>(`SELECT publication_state FROM listings WHERE id = $1 FOR UPDATE`, [input.listingId]);
    const res = await tx.query<{ property_id: string }>(
      `UPDATE listings SET publication_state = $2, version = version + 1, updated_at = NOW()
       WHERE id = $1 AND publication_state = ANY($3::text[]) RETURNING property_id`,
      [input.listingId, to, from]
    );
    if (!res.rows[0]) throw new Error("NOT_OPEN");
    if (old.rows[0].publication_state === "let") await askOwnerAgain(tx, input.listingId);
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
    const { propertyId } = await listingPhotosChanged(tx, input.listingId);
    await audit(tx, actor, propertyId, input.listingId, `listing.photo_${input.change}`);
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

