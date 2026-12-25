import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDbClient, runMigrations, type DbClient } from "@/db/client";
import { acceptInvitation, createPersonAndInvitation } from "@/lib/auth";
import { processOutboxBatch } from "@/lib/outbox";
import {
  convertLeadToPerson,
  mergeDuplicateLead,
  submitEnquiry,
} from "@/lib/leads";
import {
  activateManagementAgreement,
  addOwnershipRecord,
  createComplex,
  createManagementAgreementDraft,
  createPropertyDraft,
  verifyOwnership,
} from "@/lib/properties";
import {
  createZohoLeadSyncHandler,
  MockZohoCrmAdapter,
} from "@/lib/integrations/zoho-crm";
import { LocalVaultAdapter, uploadPrivateDocument } from "@/lib/vault";
import { exportJsonSnapshot, restoreJsonSnapshot } from "../scripts/backup-restore";

describe("enquiries, onboarding and restore", () => {
  let db: DbClient;
  let adminAccountId: string;
  let vaultDir: string;
  let vault: LocalVaultAdapter;

  beforeEach(async () => {
    db = await createDbClient({ dataDir: "memory://" });
    await runMigrations(db);
    vaultDir = fs.mkdtempSync(path.join(os.tmpdir(), "ipm-s1-vault-"));
    vault = new LocalVaultAdapter(vaultDir);

    const inv = await createPersonAndInvitation(db, {
      fullName: "IPM Operator",
      email: "operator@ipm.local",
      role: "admin",
      scopeType: "global",
      correlationId: "s1-setup-1",
    });
    const acc = await acceptInvitation(db, {
      rawToken: inv.rawToken,
      password: "OperatorPass!123",
      correlationId: "s1-setup-2",
    });
    adminAccountId = acc.accountId;
  });

  afterEach(async () => {
    if (db) await db.close();
    if (vaultDir) fs.rmSync(vaultDir, { recursive: true, force: true });
  });

  it("saves an enquiry once and reaches the CRM after an outage", async () => {
    const first = await submitEnquiry(db, {
      idempotencyKey: "req-idem-001",
      source: "website_owner",
      intent: "rent_out",
      fullName: "Subrata Roy",
      email: "subrata@example.com",
      phone: "+919830011223",
      locality: "Joka",
      consentGiven: true,
      correlationId: "corr-t01-1",
    });

    const dup = await submitEnquiry(db, {
      idempotencyKey: "req-idem-001",
      source: "website_owner",
      intent: "rent_out",
      fullName: "Subrata Roy",
      email: "subrata@example.com",
      phone: "+919830011223",
      locality: "Joka",
      consentGiven: true,
      correlationId: "corr-t01-2",
    });

    expect(first.deduplicated).toBe(false);
    expect(dup.deduplicated).toBe(true);
    expect(dup.leadId).toBe(first.leadId);

    // Simulate CRM timeout -> local lead remains intact, outbox schedules retry
    const zoho = new MockZohoCrmAdapter();
    zoho.failureMode = "timeout";
    const handler = createZohoLeadSyncHandler(db, zoho);

    const batch1 = await processOutboxBatch(db, { "lead.created": handler }, { maxAttempts: 3 });
    expect(batch1.retried).toBe(1);

    // CRM recovers -> replay succeeds and creates 1 external_mapping
    zoho.failureMode = "none";
    await db.query(`UPDATE outbox_events SET next_attempt_at = NOW()`);
    const batch2 = await processOutboxBatch(db, { "lead.created": handler }, { maxAttempts: 3 });
    expect(batch2.succeeded).toBe(1);

    const mappingRes = await db.query<{ external_id: string }>(
      `SELECT external_id FROM external_mappings WHERE local_entity_id = $1 AND provider = 'zoho_crm'`,
      [first.leadId]
    );
    expect(mappingRes.rows.length).toBe(1);
    expect(zoho.syncedLeads.size).toBe(1);

    // A record number from the old matching by phone or email may be someone else's, so it is never written to again.
    await db.query(`UPDATE external_mappings SET external_id = 'shared', external_version = 'v8' WHERE local_entity_id = $1`, [first.leadId]);
    await db.query(`UPDATE outbox_events SET status = 'queued', next_attempt_at = NOW()`);
    await processOutboxBatch(db, { "lead.created": handler }, { maxAttempts: 3 });
    expect(zoho.syncedLeads.get(first.leadId)?.externalId).not.toBe("shared");
    const replaced = await db.query<{ external_id: string }>(`SELECT external_id FROM external_mappings WHERE local_entity_id = $1`, [first.leadId]);
    expect(replaced.rows[0].external_id).not.toBe("shared");
  });

  it("flags a repeat contact, lets staff join the two and links the person", async () => {
    const l1 = await submitEnquiry(db, {
      idempotencyKey: "dup-1",
      source: "website_owner",
      intent: "owner_management",
      fullName: "Meera Das",
      email: "meera@example.com",
      consentGiven: true,
      correlationId: "corr-t02-1",
    });
    const l2 = await submitEnquiry(db, {
      idempotencyKey: "dup-2",
      source: "website_contact",
      intent: "general",
      fullName: "Meera D.",
      email: "meera@example.com",
      consentGiven: true,
      correlationId: "corr-t02-2",
    });

    expect(l2.potentialDuplicateOf).toBe(l1.leadId);

    await mergeDuplicateLead(db, {
      duplicateLeadId: l2.leadId,
      canonicalLeadId: l1.leadId,
      actorAccountId: adminAccountId,
      reason: "Same owner enquiry",
      correlationId: "corr-t02-3",
    });

    const conv1 = await convertLeadToPerson(db, {
      leadId: l1.leadId,
      actorAccountId: adminAccountId,
      correlationId: "corr-t02-4",
    });
    const conv2 = await convertLeadToPerson(db, {
      leadId: l1.leadId,
      actorAccountId: adminAccountId,
      correlationId: "corr-t02-5",
    });
    expect(conv1.personId).toBe(conv2.personId);
  });

  it("refuses a repeated unit and starts an agreement only after checks", async () => {
    const { complexId } = await createComplex(db, {
      name: "Diamond Residency",
      locality: "Joka",
      addressLine: "Diamond Harbour Road, Joka",
      actorAccountId: adminAccountId,
      correlationId: "corr-t03-1",
    });

    const { propertyId } = await createPropertyDraft(db, {
      complexId,
      blockTower: "B",
      privateUnitRef: "402",
      bhk: 2,
      actorAccountId: adminAccountId,
      correlationId: "corr-t03-2",
    });

    // T04: Duplicate unit in same complex/block rejected
    await expect(
      createPropertyDraft(db, {
        complexId,
        blockTower: "B",
        privateUnitRef: "402",
        bhk: 2,
        actorAccountId: adminAccountId,
        correlationId: "corr-t03-3",
      })
    ).rejects.toThrow("DUPLICATE_UNIT_IN_COMPLEX");

    // Create owner person
    const lead = await submitEnquiry(db, {
      idempotencyKey: "owner-t03",
      source: "website_owner",
      intent: "owner_management",
      fullName: "Rohan Basu",
      email: "rohan@example.com",
      consentGiven: true,
      correlationId: "corr-t03-4",
    });
    const { personId } = await convertLeadToPerson(db, {
      leadId: lead.leadId,
      actorAccountId: adminAccountId,
      correlationId: "corr-t03-5",
    });

    const { ownershipId } = await addOwnershipRecord(db, {
      propertyId,
      personId,
      relationshipType: "owner",
      actorAccountId: adminAccountId,
      correlationId: "corr-t03-6",
    });

    const { agreementId } = await createManagementAgreementDraft(db, {
      propertyId,
      ownerPersonId: personId,
      serviceScope: "full_management",
      feeType: "percentage",
      feeValue: 8,
      actorAccountId: adminAccountId,
      correlationId: "corr-t03-7",
    });

    // T03: Missing signed document blocked
    await expect(
      activateManagementAgreement(db, {
        agreementId,
        actorAccountId: adminAccountId,
        correlationId: "corr-t03-8",
      })
    ).rejects.toThrow("SIGNED_AGREEMENT_REQUIRED");

    // Attach signed document, but ownership still pending -> blocked
    const signedDoc = await uploadPrivateDocument(db, vault, {
      classification: "agreement",
      ownerEntityType: "property",
      ownerEntityId: propertyId,
      originalFilename: "signed-pma.pdf",
      mimeType: "application/pdf",
      bytes: Buffer.from("Signed PMA"),
      uploadedByAccountId: adminAccountId,
      correlationId: "corr-t03-9",
    });
    await db.query(`UPDATE management_agreements SET signed_document_id = $2 WHERE id = $1`, [
      agreementId,
      signedDoc.documentId,
    ]);

    await expect(
      activateManagementAgreement(db, {
        agreementId,
        actorAccountId: adminAccountId,
        correlationId: "corr-t03-10",
      })
    ).rejects.toThrow("VERIFIED_OWNERSHIP_REQUIRED");

    // Verify ownership -> activation succeeds
    await verifyOwnership(db, {
      ownershipId,
      decision: "verified",
      verifierAccountId: adminAccountId,
      correlationId: "corr-t03-11",
    });

    await activateManagementAgreement(db, {
      agreementId,
      actorAccountId: adminAccountId,
      correlationId: "corr-t03-12",
    });

    const propState = await db.query<{ occupancy_status: string; readiness_status: string }>(
      `SELECT occupancy_status, readiness_status FROM properties WHERE id = $1`,
      [propertyId]
    );
    expect(propState.rows[0].occupancy_status).toBe("vacant_not_ready");
    expect(propState.rows[0].readiness_status).toBe("inspection_pending");
  });

  it("cannot change the audit trail, and restores a backup", async () => {
    await expect(db.query(`UPDATE audit_events SET action = 'tampered'`)).rejects.toThrow(
      /append-only/
    );
    await expect(db.query(`DELETE FROM audit_events`)).rejects.toThrow(/append-only/);

    await submitEnquiry(db, {
      idempotencyKey: "backup-lead-1",
      source: "website_contact",
      intent: "general",
      fullName: "Backup Check",
      phone: "+919000011111",
      consentGiven: true,
      correlationId: "corr-bak-1",
    });

    const snap = await exportJsonSnapshot(db);
    expect(snap.tables.leads?.length).toBe(1);

    const restoredDb = await createDbClient({ dataDir: "memory://" });
    try {
      await runMigrations(restoredDb);
      const res = await restoreJsonSnapshot(restoredDb, snap);
      expect(res.tableCounts.leads).toBe(1);
      const check = await restoredDb.query<{ full_name: string }>(`SELECT full_name FROM leads`);
      expect(check.rows[0].full_name).toBe("Backup Check");
    } finally {
      await restoredDb.close();
    }
  });
});
