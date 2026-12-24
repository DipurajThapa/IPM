import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";

export async function createInspection(
  db: DbClient,
  input: {
    propertyId: string;
    tenancyId?: string | null;
    inspectionType: "readiness" | "move_in" | "move_out" | "preventive";
    inspectorAccountId: string;
    correlationId: string;
  }
): Promise<{ inspectionId: string }> {
  return db.transaction(async (tx) => {
    const res = await tx.query<{ id: string }>(
      `INSERT INTO inspections (property_id, tenancy_id, inspection_type, status, inspector_account_id)
       VALUES ($1, $2, $3, 'in_progress', $4) RETURNING id`,
      [input.propertyId, input.tenancyId ?? null, input.inspectionType, input.inspectorAccountId]
    );
    await recordAudit(tx, {
      actorAccountId: input.inspectorAccountId,
      scopeType: "property",
      scopeId: input.propertyId,
      entityType: "inspection",
      entityId: res.rows[0].id,
      action: "inspection.created",
      correlationId: input.correlationId,
    });
    return { inspectionId: res.rows[0].id };
  });
}

export async function addInspectionItem(
  db: DbClient,
  input: {
    inspectionId: string;
    roomOrAsset: string;
    conditionRating: "good" | "fair" | "defect" | "urgent_defect";
    notes?: string;
    evidenceDocumentId?: string | null;
  }
): Promise<{ itemId: string }> {
  const res = await db.query<{ id: string }>(
    `INSERT INTO inspection_items (inspection_id, room_or_asset, condition_rating, notes, evidence_document_id)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [
      input.inspectionId,
      input.roomOrAsset,
      input.conditionRating,
      input.notes ?? null,
      input.evidenceDocumentId ?? null,
    ]
  );
  return { itemId: res.rows[0].id };
}

export async function completeInspectionAndAssessReadiness(
  db: DbClient,
  input: { inspectionId: string; actorAccountId: string; correlationId: string }
): Promise<{ readinessStatus: "ready" | "remediation_required" }> {
  return db.transaction(async (tx) => {
    const inspRes = await tx.query<{ id: string; property_id: string }>(
      `UPDATE inspections SET status = 'completed', completed_at = NOW(), updated_at = NOW()
       WHERE id = $1 RETURNING id, property_id`,
      [input.inspectionId]
    );
    const insp = inspRes.rows[0];
    if (!insp) throw new Error("INSPECTION_NOT_FOUND");

    const urgentRes = await tx.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM inspection_items
       WHERE inspection_id = $1 AND condition_rating = 'urgent_defect'`,
      [input.inspectionId]
    );
    const hasUrgent = Number(urgentRes.rows[0].cnt) > 0;
    const readinessStatus = hasUrgent ? "remediation_required" : "ready";

    await tx.query(
      `UPDATE properties
       SET readiness_status = $2::text,
           occupancy_status = CASE WHEN $2::text = 'ready' AND occupancy_status IN ('unverified', 'vacant_not_ready') THEN 'ready' ELSE occupancy_status END,
           version = version + 1,
           updated_at = NOW()
       WHERE id = $1`,
      [insp.property_id, readinessStatus]
    );

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      scopeType: "property",
      scopeId: insp.property_id,
      entityType: "property",
      entityId: insp.property_id,
      action: `property.readiness_${readinessStatus}`,
      correlationId: input.correlationId,
    });

    return { readinessStatus };
  });
}

export async function createListingDraft(
  db: DbClient,
  input: {
    propertyId: string;
    publicSlug: string;
    headline: string;
    description: string;
    monthlyRentPaise: number;
    securityDepositPaise: number;
    availableFrom: string;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<{ listingId: string }> {
  return db.transaction(async (tx) => {
    const res = await tx.query<{ id: string }>(
      `INSERT INTO listings (
        property_id, public_slug, headline, description,
        monthly_rent_paise, security_deposit_paise, available_from
      ) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [
        input.propertyId,
        input.publicSlug,
        input.headline,
        input.description,
        input.monthlyRentPaise,
        input.securityDepositPaise,
        input.availableFrom,
      ]
    );
    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      scopeType: "property",
      scopeId: input.propertyId,
      entityType: "listing",
      entityId: res.rows[0].id,
      action: "listing.drafted",
      correlationId: input.correlationId,
    });
    return { listingId: res.rows[0].id };
  });
}

export async function publishListing(
  db: DbClient,
  input: { listingId: string; actorAccountId: string; correlationId: string }
): Promise<void> {
  await db.transaction(async (tx) => {
    const lRes = await tx.query<{
      id: string;
      property_id: string;
      readiness_status: string;
      occupancy_status: string;
    }>(
      `SELECT l.id, l.property_id, p.readiness_status, p.occupancy_status
       FROM listings l JOIN properties p ON p.id = l.property_id
       WHERE l.id = $1 LIMIT 1`,
      [input.listingId]
    );
    const row = lRes.rows[0];
    if (!row) throw new Error("LISTING_NOT_FOUND");
    if (row.readiness_status !== "ready" || row.occupancy_status !== "ready") {
      throw new Error("PROPERTY_NOT_READY_FOR_PUBLICATION");
    }

    await tx.query(
      `UPDATE listings
       SET publication_state = 'published',
           last_verified_at = NOW(),
           approved_by = $2,
           version = version + 1,
           updated_at = NOW()
       WHERE id = $1`,
      [row.id, input.actorAccountId]
    );

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      scopeType: "property",
      scopeId: row.property_id,
      entityType: "listing",
      entityId: row.id,
      action: "listing.published",
      correlationId: input.correlationId,
    });
  });
}

export async function getPublicListings(
  db: DbClient,
  filters?: { locality?: string; bhk?: number; maxRentPaise?: number }
) {
  const conditions: string[] = [];
  const params: unknown[] = [];
  if (filters?.locality) {
    params.push(`%${filters.locality}%`);
    conditions.push(`locality ILIKE $${params.length}`);
  }
  if (filters?.bhk) {
    params.push(filters.bhk);
    conditions.push(`bhk = $${params.length}`);
  }
  if (filters?.maxRentPaise) {
    params.push(filters.maxRentPaise);
    conditions.push(`monthly_rent_paise <= $${params.length}`);
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const res = await db.query(
    `SELECT listing_id, public_slug, headline, description, monthly_rent_paise,
            security_deposit_paise, available_from, complex_name, locality, city,
            bhk, carpet_area_sqft, furnishing
     FROM listing_public_view ${where}
     ORDER BY available_from ASC`,
    params
  );
  return res.rows;
}

export async function scheduleAppointment(
  db: DbClient,
  input: {
    appointmentType: "viewing" | "inspection" | "work_order_visit";
    propertyId: string;
    resourceAccountId?: string | null;
    partyPersonId?: string | null;
    startAt: string;
    endAt: string;
    correlationId: string;
  }
): Promise<{ appointmentId: string }> {
  return db.transaction(async (tx) => {
    const conflict = await tx.query<{ id: string }>(
      `SELECT id FROM appointments
       WHERE status = 'scheduled'
         AND start_at < $2::timestamptz
         AND end_at > $1::timestamptz
         AND (property_id = $3 OR ($4::uuid IS NOT NULL AND resource_account_id = $4::uuid))
       LIMIT 1`,
      [input.startAt, input.endAt, input.propertyId, input.resourceAccountId ?? null]
    );
    if (conflict.rows[0]) {
      throw new Error("APPOINTMENT_CONFLICT");
    }

    const res = await tx.query<{ id: string }>(
      `INSERT INTO appointments (
        appointment_type, property_id, resource_account_id, party_person_id, start_at, end_at
      ) VALUES ($1, $2, $3, $4, $5::timestamptz, $6::timestamptz) RETURNING id`,
      [
        input.appointmentType,
        input.propertyId,
        input.resourceAccountId ?? null,
        input.partyPersonId ?? null,
        input.startAt,
        input.endAt,
      ]
    );

    await recordAudit(tx, {
      scopeType: "property",
      scopeId: input.propertyId,
      entityType: "appointment",
      entityId: res.rows[0].id,
      action: "appointment.scheduled",
      correlationId: input.correlationId,
    });
    return { appointmentId: res.rows[0].id };
  });
}

export async function submitApplication(
  db: DbClient,
  input: {
    listingId: string;
    applicantPersonId: string;
    proposedRentPaise: number;
    proposedMoveIn: string;
    consentGiven: boolean;
    correlationId: string;
  }
): Promise<{ applicationId: string }> {
  if (!input.consentGiven) throw new Error("CONSENT_REQUIRED");
  return db.transaction(async (tx) => {
    const lRes = await tx.query<{ property_id: string; publication_state: string }>(
      `SELECT property_id, publication_state FROM listings WHERE id = $1 LIMIT 1`,
      [input.listingId]
    );
    const listing = lRes.rows[0];
    if (!listing || listing.publication_state !== "published") {
      throw new Error("LISTING_NOT_AVAILABLE");
    }

    const res = await tx.query<{ id: string }>(
      `INSERT INTO applications (
        listing_id, property_id, applicant_person_id, proposed_rent_paise, proposed_move_in, consent_given
      ) VALUES ($1, $2, $3, $4, $5::date, TRUE) RETURNING id`,
      [
        input.listingId,
        listing.property_id,
        input.applicantPersonId,
        input.proposedRentPaise,
        input.proposedMoveIn,
      ]
    );

    await recordAudit(tx, {
      scopeType: "property",
      scopeId: listing.property_id,
      entityType: "application",
      entityId: res.rows[0].id,
      action: "application.submitted",
      correlationId: input.correlationId,
    });
    return { applicationId: res.rows[0].id };
  });
}

export async function acceptApplicationAndReserve(
  db: DbClient,
  input: {
    applicationId: string;
    decidedByAccountId: string;
    reservationHours?: number;
    correlationId: string;
  }
): Promise<void> {
  const hours = input.reservationHours ?? 72;
  await db.transaction(async (tx) => {
    const appRes = await tx.query<{ id: string; property_id: string; listing_id: string; status: string }>(
      `SELECT id, property_id, listing_id, status FROM applications WHERE id = $1 LIMIT 1`,
      [input.applicationId]
    );
    const app = appRes.rows[0];
    if (!app) throw new Error("APPLICATION_NOT_FOUND");
    if (["rejected", "withdrawn", "expired"].includes(app.status)) {
      throw new Error("APPLICATION_NOT_ELIGIBLE");
    }

    try {
      await tx.query(
        `UPDATE applications
         SET status = 'accepted',
             reservation_expires_at = NOW() + ($2 || ' hours')::interval,
             decided_by = $3,
             version = version + 1,
             updated_at = NOW()
         WHERE id = $1`,
        [app.id, String(hours), input.decidedByAccountId]
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("idx_one_active_reservation_per_property") || msg.includes("duplicate key")) {
        throw new Error("RESERVATION_CONFLICT");
      }
      throw err;
    }

    await tx.query(
      `UPDATE listings
       SET publication_state = 'reserved',
           reserved_until = NOW() + ($2 || ' hours')::interval,
           version = version + 1,
           updated_at = NOW()
       WHERE id = $1`,
      [app.listing_id, String(hours)]
    );

    await tx.query(
      `UPDATE properties SET occupancy_status = 'reserved', version = version + 1, updated_at = NOW() WHERE id = $1`,
      [app.property_id]
    );

    await recordAudit(tx, {
      actorAccountId: input.decidedByAccountId,
      scopeType: "property",
      scopeId: app.property_id,
      entityType: "application",
      entityId: app.id,
      action: "application.accepted_reserved",
      correlationId: input.correlationId,
    });
  });
}

/**
 * F18 / T08: Consent-gated verification cases with expiry and restricted evidence.
 */
export async function createVerificationCase(
  db: DbClient,
  input: {
    subjectType: "applicant" | "owner" | "vendor";
    subjectId: string;
    checkType: string;
    consentRecorded: boolean;
    evidenceDocumentId?: string | null;
    expiresInDays?: number;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<{ caseId: string }> {
  if (!input.consentRecorded) {
    throw new Error("VERIFICATION_CONSENT_REQUIRED");
  }
  const days = input.expiresInDays ?? 90;

  return db.transaction(async (tx) => {
    const res = await tx.query<{ id: string }>(
      `INSERT INTO verification_cases (
        subject_type, subject_id, check_type, consent_recorded, evidence_document_id, expires_at
      ) VALUES ($1, $2, $3, TRUE, $4, NOW() + ($5 || ' days')::interval)
      RETURNING id`,
      [input.subjectType, input.subjectId, input.checkType, input.evidenceDocumentId ?? null, String(days)]
    );

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      entityType: "verification_case",
      entityId: res.rows[0].id,
      action: "verification.created",
      correlationId: input.correlationId,
      metadata: { subjectType: input.subjectType, checkType: input.checkType },
    });

    return { caseId: res.rows[0].id };
  });
}

export async function decideVerificationCase(
  db: DbClient,
  input: {
    caseId: string;
    decision: "passed" | "failed";
    verifierAccountId: string;
    notes?: string;
    correlationId: string;
  }
): Promise<void> {
  const cur = await db.query<{ id: string; expires_at: string | null; status: string }>(
    `SELECT id, expires_at, status FROM verification_cases WHERE id = $1 LIMIT 1`,
    [input.caseId]
  );
  const vc = cur.rows[0];
  if (!vc) throw new Error("VERIFICATION_NOT_FOUND");
  if (vc.expires_at && new Date(vc.expires_at).getTime() <= Date.now()) {
    await db.query(`UPDATE verification_cases SET status = 'expired', updated_at = NOW() WHERE id = $1`, [vc.id]);
    throw new Error("VERIFICATION_EXPIRED");
  }

  await db.transaction(async (tx) => {
    await tx.query(
      `UPDATE verification_cases
       SET status = $2, verifier_account_id = $3, notes = $4, version = version + 1, updated_at = NOW()
       WHERE id = $1`,
      [vc.id, input.decision, input.verifierAccountId, input.notes ?? null]
    );

    await recordAudit(tx, {
      actorAccountId: input.verifierAccountId,
      entityType: "verification_case",
      entityId: vc.id,
      action: `verification.${input.decision}`,
      correlationId: input.correlationId,
    });
  });
}

/**
 * F12: Property readiness & remediation gate.
 * Approves property readiness only when no open urgent service requests remain.
 */
export async function resolveRemediationAndReady(
  db: DbClient,
  input: { propertyId: string; actorAccountId: string; correlationId: string }
): Promise<{ readinessStatus: "ready" }> {
  return db.transaction(async (tx) => {
    const openUrgent = await tx.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM service_requests
       WHERE property_id = $1 AND priority = 'emergency' AND status NOT IN ('resolved', 'closed', 'cancelled')`,
      [input.propertyId]
    );
    if (Number(openUrgent.rows[0].cnt) > 0) {
      throw new Error("OPEN_REMEDIATION_REQUESTS_EXIST");
    }

    const latestInsp = await tx.query<{ id: string }>(
      `SELECT id FROM inspections WHERE property_id = $1 AND status = 'completed' ORDER BY completed_at DESC LIMIT 1`,
      [input.propertyId]
    );
    if (!latestInsp.rows[0]) {
      throw new Error("COMPLETED_INSPECTION_REQUIRED");
    }

    await tx.query(
      `UPDATE properties
       SET readiness_status = 'ready',
           occupancy_status = CASE WHEN occupancy_status IN ('unverified', 'vacant_not_ready') THEN 'ready' ELSE occupancy_status END,
           version = version + 1,
           updated_at = NOW()
       WHERE id = $1`,
      [input.propertyId]
    );

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      scopeType: "property",
      scopeId: input.propertyId,
      entityType: "property",
      entityId: input.propertyId,
      action: "property.remediation_resolved_ready",
      correlationId: input.correlationId,
    });

    return { readinessStatus: "ready" };
  });
}
