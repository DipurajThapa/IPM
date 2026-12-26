import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";

export async function createComplex(
  db: DbClient,
  input: {
    name: string;
    locality: string;
    city?: string;
    addressLine: string;
    pincode?: string;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<{ complexId: string }> {
  return db.transaction(async (tx) => {
    const saved = await tx.query(`SELECT 1 FROM complexes WHERE LOWER(name) = LOWER($1) AND LOWER(locality) = LOWER($2)`, [input.name.trim(), input.locality.trim()]);
    if (saved.rows[0]) throw new Error("COMPLEX_ALREADY_SAVED");
    const res = await tx.query<{ id: string }>(
      `INSERT INTO complexes (name, locality, city, address_line, pincode)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [
        input.name.trim(),
        input.locality.trim(),
        input.city?.trim() || "Kolkata",
        input.addressLine.trim(),
        input.pincode?.trim() || null,
      ]
    );

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      actorRole: "admin",
      entityType: "complex",
      entityId: res.rows[0].id,
      action: "complex.created",
      correlationId: input.correlationId,
    });

    return { complexId: res.rows[0].id };
  });
}

/** "Flat C-0704" and "c 704" come out the same. */
const plain = (s: string | null | undefined) =>
  (s ?? "").toLowerCase().replace(/^\s*(?:flat|unit|apartment|apt|door)\b\.?\s*(?:no\b\.?)?/, "").replace(/[^a-z0-9]/g, "").replace(/(?<!\d)0+(?=\d)/g, "");

/** Tower C with 704, or C-704, or "c 704" is one flat however it is typed. */
function flatKey(block: string | null | undefined, unit: string) {
  const tower = plain(block).replace(/^(tower|block)(?=.)/, "");
  const typed = plain(unit);
  const number = /[a-z]/.test(tower) && typed.startsWith(tower) && typed !== tower ? typed.slice(tower.length) : typed;
  return { tower, number, whole: tower + number };
}

async function requireNewUnit(tx: DbClient, input: { complexId: string; blockTower?: string | null; privateUnitRef?: string | null }): Promise<void> {
  if (!input.privateUnitRef?.trim()) return;
  // Two people adding flats to one complex wait for each other here.
  await tx.query(`SELECT id FROM complexes WHERE id = $1 FOR UPDATE`, [input.complexId]);
  const saved = await tx.query<{ block_tower: string | null; unit: string }>(
    `SELECT block_tower, private_unit_ref AS unit FROM properties WHERE complex_id = $1 AND occupancy_status <> 'archived' AND private_unit_ref IS NOT NULL`,
    [input.complexId]
  );
  const mine = flatKey(input.blockTower, input.privateUnitRef);
  const others = saved.rows.map((f) => flatKey(f.block_tower, f.unit));
  const oneTowerMissing = (o: typeof mine) => !o.tower !== !mine.tower;
  if (others.some((o) => (o.tower === mine.tower && o.number === mine.number) || (oneTowerMissing(o) && o.whole === mine.whole))) throw new Error("DUPLICATE_UNIT_IN_COMPLEX");
  if (!mine.tower && others.some((o) => o.tower && o.number === mine.number)) throw new Error("TOWER_NEEDED");
}

export async function createPropertyDraft(
  db: DbClient,
  input: {
    complexId: string;
    blockTower?: string | null;
    privateUnitRef?: string | null;
    floorNumber?: number | null;
    bhk: number;
    carpetAreaSqft?: number | null;
    furnishing?: "unfurnished" | "semi_furnished" | "fully_furnished";
    actorAccountId: string;
    correlationId: string;
  }
): Promise<{ propertyId: string }> {
  return db.transaction(async (tx) => {
    await requireNewUnit(tx, input);
    const res = await tx.query<{ id: string }>(
      `INSERT INTO properties (
        complex_id, block_tower, private_unit_ref, floor_number, bhk, carpet_area_sqft, furnishing
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id`,
      [
        input.complexId,
        input.blockTower?.trim() || null,
        input.privateUnitRef?.trim() || null,
        input.floorNumber ?? null,
        input.bhk,
        input.carpetAreaSqft ?? null,
        input.furnishing ?? "unfurnished",
      ]
    );

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      actorRole: "admin",
      scopeType: "property",
      scopeId: res.rows[0].id,
      entityType: "property",
      entityId: res.rows[0].id,
      action: "property.created",
      correlationId: input.correlationId,
    });

    return { propertyId: res.rows[0].id };
  });
}

export async function addOwnershipRecord(
  db: DbClient,
  input: {
    propertyId: string;
    personId: string;
    relationshipType: "owner" | "authorised_rep";
    authorityScope?: string;
    evidenceDocumentId?: string | null;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<{ ownershipId: string }> {
  return db.transaction(async (tx) => {
    // Adding the same person to the same flat again keeps the one record.
    const same = await tx.query<{ id: string }>(
      `SELECT id FROM ownerships WHERE property_id = $1 AND person_id = $2 AND relationship_type = $3
         AND verification_status <> 'rejected' AND (valid_until IS NULL OR valid_until > NOW()) LIMIT 1`,
      [input.propertyId, input.personId, input.relationshipType]
    );
    if (same.rows[0]) {
      await tx.query(`UPDATE ownerships SET evidence_document_id = COALESCE($2, evidence_document_id) WHERE id = $1`, [same.rows[0].id, input.evidenceDocumentId ?? null]);
      return { ownershipId: same.rows[0].id };
    }

    const res = await tx.query<{ id: string }>(
      `INSERT INTO ownerships (
        property_id, person_id, relationship_type, authority_scope, evidence_document_id
      ) VALUES ($1, $2, $3, $4, $5)
      RETURNING id`,
      [
        input.propertyId,
        input.personId,
        input.relationshipType,
        input.authorityScope ?? "full",
        input.evidenceDocumentId ?? null,
      ]
    );

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      actorRole: "admin",
      scopeType: "property",
      scopeId: input.propertyId,
      entityType: "ownership",
      entityId: res.rows[0].id,
      action: "ownership.recorded",
      correlationId: input.correlationId,
    });

    return { ownershipId: res.rows[0].id };
  });
}

/** A decision put right: the owner's login opens the flat again. Without a login yet, staff send a new link. */
async function openAccess(tx: DbClient, ownershipId: string): Promise<void> {
  await tx.query(
    `INSERT INTO role_grants (account_id, role, scope_type, scope_id)
     SELECT a.id, CASE WHEN o.relationship_type = 'owner' THEN 'owner' ELSE 'owner_rep' END, 'property', o.property_id
     FROM ownerships o JOIN accounts a ON a.person_id = o.person_id AND a.status = 'active'
     JOIN properties p ON p.id = o.property_id AND p.occupancy_status <> 'archived'
     WHERE o.id = $1 AND (o.valid_until IS NULL OR o.valid_until > NOW()) AND NOT EXISTS (SELECT 1 FROM role_grants rg WHERE rg.account_id = a.id AND rg.scope_type = 'property' AND rg.scope_id = o.property_id AND rg.revoked_at IS NULL)`,
    [ownershipId]
  );
}

/** The flat is not theirs: their login no longer opens it, and links already sent stop opening it. */
async function closeAccess(tx: DbClient, o: { property_id: string; person_id: string }): Promise<void> {
  // A link that also covers another flat of theirs keeps working for that one.
  await tx.query(
    `UPDATE invitations i SET scope_id = other.property_id, role = other.role
     FROM (SELECT o.property_id, CASE WHEN o.relationship_type = 'owner' THEN 'owner' ELSE 'owner_rep' END AS role
           FROM ownerships o JOIN properties p ON p.id = o.property_id AND p.occupancy_status <> 'archived'
           WHERE o.person_id = $2 AND o.property_id <> $1 AND o.verification_status <> 'rejected' AND (o.valid_until IS NULL OR o.valid_until > NOW()) LIMIT 1) other
     WHERE i.scope_type = 'property' AND i.scope_id = $1 AND i.person_id = $2 AND i.used_at IS NULL AND i.expires_at > NOW()`,
    [o.property_id, o.person_id]
  );
  await tx.query(
    `UPDATE invitations SET expires_at = NOW() WHERE scope_type = 'property' AND scope_id = $1 AND person_id = $2 AND used_at IS NULL AND expires_at > NOW()`,
    [o.property_id, o.person_id]
  );
  await tx.query(
    `UPDATE role_grants rg SET revoked_at = NOW() FROM accounts a
     WHERE rg.account_id = a.id AND a.person_id = $2 AND rg.scope_type = 'property' AND rg.scope_id = $1 AND rg.revoked_at IS NULL`,
    [o.property_id, o.person_id]
  );
}

/** Someone acting for an owner stops doing so when that owner's link to the flat ends. */
async function endReps(tx: DbClient, propertyId: string): Promise<void> {
  const reps = await tx.query<{ property_id: string; person_id: string }>(
    `UPDATE ownerships SET verification_status = 'rejected', version = version + 1, updated_at = NOW()
     WHERE property_id = $1 AND relationship_type = 'authorised_rep' AND verification_status <> 'rejected'
     RETURNING property_id, person_id`,
    [propertyId]
  );
  for (const rep of reps.rows) await closeAccess(tx, rep);
}

export async function verifyOwnership(
  db: DbClient,
  input: {
    ownershipId: string;
    decision: "verified" | "rejected";
    verifierAccountId: string;
    correlationId: string;
  }
): Promise<void> {
  await db.transaction(async (tx) => {
    const res = await tx.query<{ id: string; property_id: string; person_id: string; relationship_type: string }>(
      `UPDATE ownerships
       SET verification_status = $2,
           verified_by = $3,
           verified_at = NOW(),
           version = version + 1,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, property_id, person_id, relationship_type`,
      [input.ownershipId, input.decision, input.verifierAccountId]
    );
    if (!res.rows[0]) throw new Error("OWNERSHIP_NOT_FOUND");
    if (input.decision === "rejected") {
      await closeAccess(tx, res.rows[0]);
      if (res.rows[0].relationship_type === "owner") await endReps(tx, res.rows[0].property_id);
    } else await openAccess(tx, res.rows[0].id);

    await recordAudit(tx, {
      actorAccountId: input.verifierAccountId,
      actorRole: "admin",
      scopeType: "property",
      scopeId: res.rows[0].property_id,
      entityType: "ownership",
      entityId: input.ownershipId,
      action: `ownership.${input.decision}`,
      correlationId: input.correlationId,
    });
  });
}

export async function createManagementAgreementDraft(
  db: DbClient,
  input: {
    propertyId: string;
    ownerPersonId: string;
    serviceScope: "full_management" | "leasing_only" | "maintenance_only";
    feeType: "percentage" | "fixed_paise";
    feeValue: number;
    approvalLimitPaise?: number;
    signedDocumentId?: string | null;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<{ agreementId: string }> {
  return db.transaction(async (tx) => {
    const res = await tx.query<{ id: string }>(
      `INSERT INTO management_agreements (
        property_id, owner_person_id, service_scope, fee_type, fee_value, approval_limit_paise, signed_document_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id`,
      [
        input.propertyId,
        input.ownerPersonId,
        input.serviceScope,
        input.feeType,
        input.feeValue,
        input.approvalLimitPaise ?? 0,
        input.signedDocumentId ?? null,
      ]
    );

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      actorRole: "admin",
      scopeType: "property",
      scopeId: input.propertyId,
      entityType: "management_agreement",
      entityId: res.rows[0].id,
      action: "agreement.drafted",
      correlationId: input.correlationId,
    });

    return { agreementId: res.rows[0].id };
  });
}

/**
 * R03 / T03: Cannot activate management unless property has at least one VERIFIED
 * ownership/authorised_rep AND the agreement has a signed document attached.
 */
export async function activateManagementAgreement(
  db: DbClient,
  input: {
    agreementId: string;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<void> {
  await db.transaction(async (tx) => {
    const agRes = await tx.query<{
      id: string;
      property_id: string;
      owner_person_id: string;
      signed_document_id: string | null;
      status: string;
    }>(
      `SELECT id, property_id, owner_person_id, signed_document_id, status
       FROM management_agreements WHERE id = $1 LIMIT 1`,
      [input.agreementId]
    );

    const ag = agRes.rows[0];
    if (!ag) throw new Error("AGREEMENT_NOT_FOUND");
    if (ag.status === "terminated") throw new Error("AGREEMENT_NOT_OPEN");
    if (!ag.signed_document_id) {
      throw new Error("SIGNED_AGREEMENT_REQUIRED");
    }

    const verifiedOwn = await tx.query<{ id: string }>(
      `SELECT id FROM ownerships
       WHERE property_id = $1
         AND person_id = $2
         AND verification_status = 'verified'
         AND (valid_until IS NULL OR valid_until > NOW())
       LIMIT 1`,
      [ag.property_id, ag.owner_person_id]
    );

    if (!verifiedOwn.rows[0]) {
      throw new Error("VERIFIED_OWNERSHIP_REQUIRED");
    }

    await tx.query(
      `UPDATE management_agreements
       SET status = 'active',
           effective_from = COALESCE(effective_from, NOW()),
           activated_by = $2,
           activated_at = NOW(),
           version = version + 1,
           updated_at = NOW()
       WHERE id = $1`,
      [ag.id, input.actorAccountId]
    );

    await tx.query(
      `UPDATE properties
       SET occupancy_status = CASE WHEN occupancy_status = 'unverified' THEN 'vacant_not_ready' ELSE occupancy_status END,
           readiness_status = CASE WHEN readiness_status = 'draft' THEN 'inspection_pending' ELSE readiness_status END,
           version = version + 1,
           updated_at = NOW()
       WHERE id = $1`,
      [ag.property_id]
    );

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      actorRole: "admin",
      scopeType: "property",
      scopeId: ag.property_id,
      entityType: "management_agreement",
      entityId: ag.id,
      action: "agreement.activated",
      correlationId: input.correlationId,
    });
  });
}

/**
 * F43 / WF14: Owner management exit & offboarding.
 * Terminates active agreement, unpublishes listings, revokes property-scoped owner grants
 * while preserving historical audit/statements (R16).
 */
export async function offboardOwnerManagement(
  db: DbClient,
  input: {
    propertyId: string;
    ownerPersonId: string;
    reason: string;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<{ terminatedAgreements: number; withdrawnListings: number; revokedGrants: number }> {
  return db.transaction(async (tx) => {
    const activeTenancy = await tx.query<{ id: string }>(
      `SELECT id FROM tenancies WHERE property_id = $1 AND status IN ('signed', 'move_in_pending', 'active', 'notice') LIMIT 1`,
      [input.propertyId]
    );
    if (activeTenancy.rows[0]) {
      throw new Error("ACTIVE_TENANCY_MUST_BE_HANDED_OVER_OR_ENDED");
    }
    // Money the outgoing owner still has to answer about is settled before the flat changes hands.
    const unanswered = await tx.query(
      `SELECT 1 FROM tenant_bills WHERE property_id = $1 AND status = 'waiting'
       UNION ALL SELECT 1 FROM deposit_obligations d JOIN tenancies t ON t.id = d.tenancy_id WHERE t.property_id = $1 AND d.unused_rent_status = 'waiting'`,
      [input.propertyId]
    );
    if (unanswered.rows[0]) throw new Error("OWNER_ANSWER_WAITING");
    const theirs = await tx.query(`SELECT 1 FROM ownerships WHERE property_id = $1 AND person_id = $2 AND verification_status <> 'rejected'`, [input.propertyId, input.ownerPersonId]);
    if (!theirs.rows[0]) throw new Error("OWNERSHIP_NOT_FOUND");

    const agRes = await tx.query<{ id: string }>(
      `UPDATE management_agreements
       SET status = 'terminated', effective_until = NOW(), version = version + 1, updated_at = NOW()
       WHERE property_id = $1 AND owner_person_id = $2 AND status IN ('draft', 'pending_signature', 'active', 'notice')
       RETURNING id`,
      [input.propertyId, input.ownerPersonId]
    );

    const listRes = await tx.query<{ id: string }>(
      `UPDATE listings
       SET publication_state = 'withdrawn', version = version + 1, updated_at = NOW()
       WHERE property_id = $1 AND publication_state IN ('draft', 'review', 'published', 'paused', 'reserved')
       RETURNING id`,
      [input.propertyId]
    );

    await tx.query(
      `UPDATE properties
       SET occupancy_status = 'archived', readiness_status = 'suspended', version = version + 1, updated_at = NOW()
       WHERE id = $1`,
      [input.propertyId]
    );

    await tx.query(
      `UPDATE invitations SET expires_at = NOW() WHERE scope_type = 'property' AND scope_id = $1 AND used_at IS NULL`,
      [input.propertyId]
    );

    const grantRes = await tx.query<{ id: string }>(
      `UPDATE role_grants rg
       SET revoked_at = NOW()
       FROM accounts a
       WHERE rg.account_id = a.id
         AND a.person_id = $1
         AND rg.scope_type = 'property'
         AND rg.scope_id = $2
         AND rg.revoked_at IS NULL
       RETURNING rg.id`,
      [input.ownerPersonId, input.propertyId]
    );
    await endReps(tx, input.propertyId);

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      actorRole: "admin",
      scopeType: "property",
      scopeId: input.propertyId,
      entityType: "property",
      entityId: input.propertyId,
      action: "owner.offboarded",
      correlationId: input.correlationId,
      metadata: {
        ownerPersonId: input.ownerPersonId,
        reason: input.reason,
        terminatedAgreements: agRes.rows.length,
        withdrawnListings: listRes.rows.length,
        revokedGrants: grantRes.rows.length,
      },
    });

    return {
      terminatedAgreements: agRes.rows.length,
      withdrawnListings: listRes.rows.length,
      revokedGrants: grantRes.rows.length,
    };
  });
}

/**
 * F11: Property inventory & key custody register (D11).
 */
export async function addPropertyAsset(
  db: DbClient,
  input: {
    propertyId: string;
    assetType: "key_set" | "appliance" | "fixture" | "meter";
    label: string;
    conditionStatus?: string;
    custodyHolder?: string | null;
    restrictedAccessNote?: string | null;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<{ assetId: string }> {
  return db.transaction(async (tx) => {
    const res = await tx.query<{ id: string }>(
      `INSERT INTO property_assets (
        property_id, asset_type, label, condition_status, custody_holder, restricted_access_note
      ) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [
        input.propertyId,
        input.assetType,
        input.label.trim(),
        input.conditionStatus ?? "good",
        input.custodyHolder ?? null,
        input.restrictedAccessNote ?? null,
      ]
    );

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      scopeType: "property",
      scopeId: input.propertyId,
      entityType: "property_asset",
      entityId: res.rows[0].id,
      action: "property_asset.created",
      correlationId: input.correlationId,
      metadata: { assetType: input.assetType, label: input.label },
    });

    return { assetId: res.rows[0].id };
  });
}

export async function updateKeyCustody(
  db: DbClient,
  input: {
    assetId: string;
    propertyId: string;
    custodyHolder: string;
    conditionStatus?: string;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<void> {
  await db.transaction(async (tx) => {
    const res = await tx.query<{ id: string }>(
      `UPDATE property_assets
       SET custody_holder = $2,
           condition_status = COALESCE($3, condition_status),
           version = version + 1,
           updated_at = NOW()
       WHERE id = $1 AND property_id = $4
       RETURNING id`,
      [input.assetId, input.custodyHolder, input.conditionStatus ?? null, input.propertyId]
    );
    if (!res.rows[0]) throw new Error("ASSET_NOT_FOUND");

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      scopeType: "property",
      scopeId: input.propertyId,
      entityType: "property_asset",
      entityId: input.assetId,
      action: "property_asset.custody_updated",
      correlationId: input.correlationId,
      metadata: { custodyHolder: input.custodyHolder },
    });
  });
}

export async function listPropertyAssets(
  db: DbClient,
  propertyId: string,
  includeRestrictedNotes: boolean
) {
  const res = await db.query(
    includeRestrictedNotes
      ? `SELECT id, property_id, asset_type, label, condition_status, custody_holder, restricted_access_note, version, updated_at
         FROM property_assets WHERE property_id = $1 ORDER BY created_at DESC`
      : `SELECT id, property_id, asset_type, label, condition_status, custody_holder, version, updated_at
         FROM property_assets WHERE property_id = $1 ORDER BY created_at DESC`,
    [propertyId]
  );
  return res.rows;
}
