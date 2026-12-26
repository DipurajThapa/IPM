import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";
import { createPersonAndInvitation, STAFF_ROLES } from "@/lib/auth";
import { savePerson, type PersonDetails } from "@/lib/people";
import { addOwnershipRecord, createComplex, createPropertyDraft, verifyOwnership } from "@/lib/properties";

export const INVITE_HOURS = 7 * 24;

export interface StaffActor {
  accountId: string;
  correlationId: string;
}

export interface OfferInput extends PersonDetails {
  leadId?: string;
  propertyId?: string;
  flat?: {
    complexId?: string;
    newComplex?: string;
    newComplexAddress?: string;
    blockTower?: string;
    unit: string;
    bhk: number;
    furnishing: "unfurnished" | "semi_furnished" | "fully_furnished";
  };
  serviceScope: "full_management" | "leasing_only" | "maintenance_only";
  visitFrequency: "fortnightly" | "monthly" | "none";
  feeType: "percentage" | "fixed_paise";
  feeValue: number;
  placementFeePaise: number;
  notes?: string;
}

async function findOrCreateFlat(tx: DbClient, actor: StaffActor, input: OfferInput): Promise<string> {
  const base = { actorAccountId: actor.accountId, correlationId: actor.correlationId };
  if (input.propertyId) return input.propertyId;
  if (!input.flat) throw new Error("FLAT_REQUIRED");
  let complexId = input.flat.complexId;
  if (!complexId) {
    const made = await createComplex(tx, {
      name: input.flat.newComplex ?? "",
      locality: "Joka",
      addressLine: input.flat.newComplexAddress ?? "",
      ...base,
    });
    complexId = made.complexId;
  }
  const { propertyId } = await createPropertyDraft(tx, {
    complexId,
    blockTower: input.flat.blockTower,
    privateUnitRef: input.flat.unit,
    bhk: input.flat.bhk,
    furnishing: input.flat.furnishing,
    ...base,
  });
  return propertyId;
}

async function linkOwner(tx: DbClient, actor: StaffActor, propertyId: string, personId: string): Promise<void> {
  const owners = await tx.query<{ person_id: string }>(
    `SELECT person_id FROM ownerships WHERE property_id = $1 AND relationship_type = 'owner' AND verification_status <> 'rejected'`,
    [propertyId]
  );
  if (owners.rows.some((o) => o.person_id === personId)) return;
  if (owners.rows.length > 0) throw new Error("FLAT_HAS_ANOTHER_OWNER");
  await addOwnershipRecord(tx, {
    propertyId,
    personId,
    relationshipType: "owner",
    actorAccountId: actor.accountId,
    correlationId: actor.correlationId,
  });
}

export async function expireOldLinks(tx: DbClient, email: string): Promise<void> {
  await tx.query(`UPDATE invitations SET expires_at = NOW() WHERE LOWER(email) = LOWER($1) AND used_at IS NULL AND expires_at > NOW() AND role NOT IN ${STAFF_ROLES}`, [email]);
}

/** An owner who already has a login keeps their password. The new flat is added to it. A new owner gets a private link. */
async function giveAccess(
  tx: DbClient,
  actor: StaffActor,
  propertyId: string,
  owner: PersonDetails
): Promise<{ personId: string; inviteToken: string | null }> {
  await savePerson(tx, actor, owner);
  const known = await tx.query<{ id: string; person_id: string }>(
    `SELECT id, person_id FROM accounts WHERE LOWER(email) = LOWER($1) AND status = 'active' LIMIT 1`,
    [owner.email]
  );
  if (known.rows[0]) {
    await tx.query(
      `INSERT INTO role_grants (account_id, role, scope_type, scope_id, granted_by)
       SELECT $1::uuid, 'owner', 'property', $2::uuid, $3::uuid
       WHERE NOT EXISTS (
         SELECT 1 FROM role_grants WHERE account_id = $1::uuid AND role = 'owner' AND scope_type = 'property' AND scope_id = $2::uuid AND revoked_at IS NULL
       )`,
      [known.rows[0].id, propertyId, actor.accountId]
    );
    return { personId: known.rows[0].person_id, inviteToken: null };
  }
  await expireOldLinks(tx, owner.email);
  const invite = await createPersonAndInvitation(tx, {
    ...owner,
    role: "owner",
    scopeType: "property",
    scopeId: propertyId,
    expiresInHours: INVITE_HOURS,
    createdByAccountId: actor.accountId,
    correlationId: actor.correlationId,
  });
  return { personId: invite.personId, inviteToken: invite.rawToken };
}

/** Turns an enquiry into a flat, an owner, a written offer and a private link, all or nothing. */
export async function prepareOwnerOffer(
  db: DbClient,
  actor: StaffActor,
  input: OfferInput
): Promise<{ propertyId: string; agreementId: string; inviteToken: string | null }> {
  return db.transaction(async (tx) => {
    const propertyId = await findOrCreateFlat(tx, actor, input);
    const running = await tx.query(`SELECT 1 FROM management_agreements WHERE property_id = $1 AND status = 'active' LIMIT 1`, [propertyId]);
    if (running.rows[0]) throw new Error("FLAT_ALREADY_MANAGED");

    const invite = await giveAccess(tx, actor, propertyId, { fullName: input.fullName, email: input.email.trim(), phone: input.phone, savedDetails: input.savedDetails });
    await linkOwner(tx, actor, propertyId, invite.personId);

    // A new offer replaces any earlier one that was not started.
    await tx.query(
      `UPDATE management_agreements SET status = 'terminated', effective_until = NOW(), version = version + 1, updated_at = NOW()
       WHERE property_id = $1 AND status IN ('draft', 'pending_signature')`,
      [propertyId]
    );
    const offer = await tx.query<{ id: string }>(
      `INSERT INTO management_agreements (
        property_id, owner_person_id, service_scope, fee_type, fee_value, status,
        visit_frequency, placement_fee_paise, offer_notes, sent_at
      ) VALUES ($1, $2, $3, $4, $5, 'pending_signature', $6, $7, $8, NOW()) RETURNING id`,
      [propertyId, invite.personId, input.serviceScope, input.feeType, input.feeValue, input.visitFrequency, input.placementFeePaise, input.notes?.trim() || null]
    );
    if (input.leadId) {
      await tx.query(
        `UPDATE leads SET status = 'converted', converted_person_id = $2, version = version + 1, updated_at = NOW() WHERE id = $1`,
        [input.leadId, invite.personId]
      );
    }
    await recordAudit(tx, {
      actorAccountId: actor.accountId,
      actorRole: "admin",
      scopeType: "property",
      scopeId: propertyId,
      entityType: "management_agreement",
      entityId: offer.rows[0].id,
      action: "offer.sent",
      correlationId: actor.correlationId,
    });
    return { propertyId, agreementId: offer.rows[0].id, inviteToken: invite.inviteToken };
  });
}

/** A fresh link for the same owner: first login, lost link or forgotten password. */
export async function createOwnerLink(db: DbClient, actor: StaffActor, propertyId: string): Promise<{ inviteToken: string }> {
  const owner = await db.query<{ full_name: string; email: string }>(
    `SELECT per.full_name, COALESCE(a.email, per.email) AS email
     FROM ownerships o JOIN persons per ON per.id = o.person_id LEFT JOIN accounts a ON a.person_id = per.id
     WHERE o.property_id = $1 AND o.relationship_type = 'owner' AND o.verification_status <> 'rejected'
     ORDER BY o.created_at DESC LIMIT 1`,
    [propertyId]
  );
  if (!owner.rows[0]?.email) throw new Error("OWNER_EMAIL_MISSING");
  await expireOldLinks(db, owner.rows[0].email);
  const invite = await createPersonAndInvitation(db, {
    fullName: owner.rows[0].full_name,
    email: owner.rows[0].email,
    role: "owner",
    scopeType: "property",
    scopeId: propertyId,
    expiresInHours: INVITE_HOURS,
    createdByAccountId: actor.accountId,
    correlationId: actor.correlationId,
  });
  return { inviteToken: invite.rawToken };
}

/** Someone the owner has asked to act for them, such as a relative nearby. They see the flat and can answer for the owner. */
export async function addRep(db: DbClient, actor: StaffActor, input: { propertyId: string; fullName: string; email: string; phone?: string }): Promise<{ inviteToken: string | null }> {
  return db.transaction(async (tx) => {
    const owner = await tx.query(`SELECT 1 FROM ownerships WHERE property_id = $1 AND relationship_type = 'owner' AND verification_status = 'verified'`, [input.propertyId]);
    if (!owner.rows[0]) throw new Error("OWNER_NOT_CHECKED");
    const known = await tx.query<{ person_id: string }>(`SELECT person_id FROM accounts WHERE LOWER(email) = LOWER($1) AND status = 'active'`, [input.email]);
    let personId = known.rows[0]?.person_id;
    let inviteToken: string | null = null;
    if (!personId) {
      await expireOldLinks(tx, input.email);
      const invite = await createPersonAndInvitation(tx, {
        fullName: input.fullName, email: input.email, phone: input.phone, role: "owner_rep", scopeType: "property", scopeId: input.propertyId,
        expiresInHours: INVITE_HOURS, createdByAccountId: actor.accountId, correlationId: actor.correlationId,
      });
      [personId, inviteToken] = [invite.personId, invite.rawToken];
    }
    const had = await tx.query<{ id: string; relationship_type: string; verification_status: string }>(
      `SELECT id, relationship_type, verification_status FROM ownerships WHERE property_id = $1 AND person_id = $2`,
      [input.propertyId, personId]
    );
    if (had.rows.some((o) => o.relationship_type === "owner" || o.verification_status !== "rejected")) throw new Error("REP_ALREADY_THERE");
    const ownershipId = had.rows[0]?.id ?? (await addOwnershipRecord(tx, { propertyId: input.propertyId, personId, relationshipType: "authorised_rep", actorAccountId: actor.accountId, correlationId: actor.correlationId })).ownershipId;
    await verifyOwnership(tx, { ownershipId, decision: "verified", verifierAccountId: actor.accountId, correlationId: actor.correlationId });
    return { inviteToken };
  });
}

export async function removeRep(db: DbClient, actor: StaffActor, input: { ownershipId: string }): Promise<void> {
  const rep = await db.query(`SELECT 1 FROM ownerships WHERE id = $1 AND relationship_type = 'authorised_rep'`, [input.ownershipId]);
  if (!rep.rows[0]) throw new Error("LOGIN_NOT_FOUND");
  await verifyOwnership(db, { ownershipId: input.ownershipId, decision: "rejected", verifierAccountId: actor.accountId, correlationId: actor.correlationId });
}

/** Lets a tenant sign in to see their rent and report repairs. Works again as a password reset. */
export async function createTenantLink(db: DbClient, actor: StaffActor, tenancyId: string): Promise<{ inviteToken: string }> {
  const res = await db.query<{ full_name: string; email: string | null }>(
    `SELECT per.full_name, COALESCE(a.email, per.email) AS email
     FROM tenancy_parties tp JOIN persons per ON per.id = tp.person_id LEFT JOIN accounts a ON a.person_id = per.id
     JOIN tenancies t ON t.id = tp.tenancy_id
     WHERE tp.tenancy_id = $1 AND tp.party_role = 'primary_tenant' AND t.status NOT IN ('move_in_pending', 'voided', 'ended') LIMIT 1`,
    [tenancyId]
  );
  const tenant = res.rows[0];
  if (!tenant?.email) throw new Error("TENANT_EMAIL_MISSING");
  await expireOldLinks(db, tenant.email);
  const invite = await createPersonAndInvitation(db, {
    fullName: tenant.full_name,
    email: tenant.email,
    role: "tenant",
    scopeType: "tenancy",
    scopeId: tenancyId,
    expiresInHours: INVITE_HOURS,
    createdByAccountId: actor.accountId,
    correlationId: actor.correlationId,
  });
  return { inviteToken: invite.rawToken };
}

export async function attachSignedAgreement(db: DbClient, actor: StaffActor, input: { agreementId: string; documentId: string }): Promise<void> {
  await db.transaction(async (tx) => {
    const res = await tx.query<{ property_id: string }>(
      `UPDATE management_agreements ma SET signed_document_id = d.id, version = ma.version + 1, updated_at = NOW()
       FROM documents d
       WHERE ma.id = $1 AND d.id = $2 AND d.owner_entity_type = 'property' AND d.owner_entity_id = ma.property_id
         AND d.classification = 'agreement' AND d.deleted_at IS NULL AND ma.status = 'pending_signature'
       RETURNING ma.property_id`,
      [input.agreementId, input.documentId]
    );
    if (!res.rows[0]) throw new Error("AGREEMENT_NOT_OPEN");
    await recordAudit(tx, {
      actorAccountId: actor.accountId,
      actorRole: "admin",
      scopeType: "property",
      scopeId: res.rows[0].property_id,
      entityType: "management_agreement",
      entityId: input.agreementId,
      action: "agreement.signed_copy_attached",
      correlationId: actor.correlationId,
    });
  });
}
