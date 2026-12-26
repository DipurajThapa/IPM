import { addPhoto } from "./photo";
import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDbClient, runMigrations, type DbClient } from "@/db/client";
import { acceptInvitation, createPersonAndInvitation, hasScopedAccess } from "@/lib/auth";
import { submitEnquiry, convertLeadToPerson } from "@/lib/leads";
import {
  activateManagementAgreement,
  addOwnershipRecord,
  createComplex,
  createManagementAgreementDraft,
  createPropertyDraft,
  offboardOwnerManagement,
  verifyOwnership,
} from "@/lib/properties";
import {
  addInspectionItem,
  completeInspectionAndAssessReadiness,
  createInspection,
  createListingDraft,
  createVerificationCase,
  decideVerificationCase,
  getPublicListings,
  publishListing,
} from "@/lib/rentals";
import {
  activateTenancy,
  generateRentCharge,
  processTenancyExit,
  recordAndReconcilePayment,
} from "@/lib/tenancy-finance";
import {
  approveVendorInvoice,
  closeServiceRequest,
  createAndAssignWorkOrder,
  createPreventiveTask,
  createServiceRequest,
  generateOwnerStatement,
  registerAndApproveVendor,
  submitAndDecideQuote,
  submitCompletionAndQa,
} from "@/lib/service-ops";
import { sendToOwner } from "@/lib/desk-ops";
import { recordOwnerAnswer } from "@/lib/owner-decisions";
import {
  createNotificationOutboxHandler,
  MockNotificationAdapter,
  queueNotification,
} from "@/lib/notifications";
import { processOutboxBatch } from "@/lib/outbox";
import { exportAuthorisedCsv } from "@/lib/exports";
import { LocalVaultAdapter, uploadPrivateDocument } from "@/lib/vault";

/** The owner reads it and says yes, as staff write it down. */
async function ownerSaysYes(db: DbClient, accountId: string, target: "listing" | "application", id: string) {
  const actor = { accountId, correlationId: "owner-yes" };
  if (target === "listing") await addPhoto(db, id);
  await sendToOwner(db, actor, { target, id, summary: "Papers checked." });
  await recordOwnerAnswer(db, actor, { target, id, decision: "approved", note: "By phone" });
}

describe("five made-up flats across all roles", () => {
  let db: DbClient;
  let vaultDir: string;
  let vault: LocalVaultAdapter;
  let adminAccountId: string;

  beforeEach(async () => {
    db = await createDbClient({ dataDir: "memory://" });
    await runMigrations(db);
    vaultDir = fs.mkdtempSync(path.join(os.tmpdir(), "ipm-s6-pilot-"));
    vault = new LocalVaultAdapter(vaultDir);

    const adminInv = await createPersonAndInvitation(db, {
      fullName: "Pilot Operator",
      email: "pilot-admin@ipm.local",
      role: "admin",
      scopeType: "global",
      correlationId: "s6-init-1",
    });
    adminAccountId = (
      await acceptInvitation(db, {
        rawToken: adminInv.rawToken,
        password: "PilotAdminPassword!123",
        correlationId: "s6-init-2",
      })
    ).accountId;
  });

  afterEach(async () => {
    if (db) await db.close();
    if (vaultDir) fs.rmSync(vaultDir, { recursive: true, force: true });
  });

  it("needs consent for checks, expires them and restricts the papers", async () => {
    const applicantPerson = (
      await db.query<{ id: string }>(
        `INSERT INTO persons (full_name, email) VALUES ('Verify Applicant', 'verify@example.com') RETURNING id`
      )
    ).rows[0].id;

    await expect(
      createVerificationCase(db, {
        subjectType: "applicant",
        subjectId: applicantPerson,
        checkType: "employment_id",
        consentRecorded: false,
        actorAccountId: adminAccountId,
        correlationId: "t08-1",
      })
    ).rejects.toThrow("VERIFICATION_CONSENT_REQUIRED");

    const { caseId } = await createVerificationCase(db, {
      subjectType: "applicant",
      subjectId: applicantPerson,
      checkType: "employment_id",
      consentRecorded: true,
      expiresInDays: 30,
      actorAccountId: adminAccountId,
      correlationId: "t08-2",
    });

    // Force expiry and verify expired case cannot silently pass
    await db.query(`UPDATE verification_cases SET expires_at = NOW() - interval '1 day' WHERE id = $1`, [
      caseId,
    ]);
    await expect(
      decideVerificationCase(db, {
        caseId,
        decision: "passed",
        verifierAccountId: adminAccountId,
        correlationId: "t08-3",
      })
    ).rejects.toThrow("VERIFICATION_EXPIRED");

    const row = await db.query<{ status: string }>(`SELECT status FROM verification_cases WHERE id = $1`, [
      caseId,
    ]);
    expect(row.rows[0].status).toBe("expired");
  });

  it("runs five flats through offboarding, messages, exports and totals", async () => {
    const { complexId } = await createComplex(db, {
      name: "Joka Greens",
      locality: "Joka",
      addressLine: "Diamond Harbour Road, Joka",
      actorAccountId: adminAccountId,
      correlationId: "s6-c-1",
    });

    // Onboard shared owner with 2 properties + 3 additional properties (total 5)
    const ownerLead = await submitEnquiry(db, {
      idempotencyKey: "s6-owner-1",
      source: "website_owner",
      intent: "owner_management",
      fullName: "Soumya Sen",
      email: "soumya@example.com",
      locality: "Joka",
      consentGiven: true,
      correlationId: "s6-o-1",
    });
    const { personId: ownerPersonId } = await convertLeadToPerson(db, {
      leadId: ownerLead.leadId,
      actorAccountId: adminAccountId,
      correlationId: "s6-o-2",
    });

    const props: string[] = [];
    for (let i = 1; i <= 5; i++) {
      const { propertyId } = await createPropertyDraft(db, {
        complexId,
        blockTower: "T1",
        privateUnitRef: `10${i}`,
        bhk: i % 2 === 0 ? 3 : 2,
        actorAccountId: adminAccountId,
        correlationId: `s6-p-${i}`,
      });
      props.push(propertyId);

      const { ownershipId } = await addOwnershipRecord(db, {
        propertyId,
        personId: ownerPersonId,
        relationshipType: "owner",
        actorAccountId: adminAccountId,
        correlationId: `s6-own-${i}`,
      });
      await verifyOwnership(db, {
        ownershipId,
        decision: "verified",
        verifierAccountId: adminAccountId,
        correlationId: `s6-vown-${i}`,
      });

      const doc = await uploadPrivateDocument(db, vault, {
        classification: "agreement",
        ownerEntityType: "property",
        ownerEntityId: propertyId,
        originalFilename: `pma-${i}.pdf`,
        mimeType: "application/pdf",
        bytes: Buffer.from(`Signed PMA ${i}`),
        uploadedByAccountId: adminAccountId,
        correlationId: `s6-doc-${i}`,
      });

      const { agreementId } = await createManagementAgreementDraft(db, {
        propertyId,
        ownerPersonId,
        serviceScope: "full_management",
        feeType: "percentage",
        feeValue: 10,
        signedDocumentId: doc.documentId,
        actorAccountId: adminAccountId,
        correlationId: `s6-ag-${i}`,
      });
      await activateManagementAgreement(db, {
        agreementId,
        actorAccountId: adminAccountId,
        correlationId: `s6-aag-${i}`,
      });
    }

    // Invite owner for Property 2 (later offboarded via F43)
    const ownerInv = await createPersonAndInvitation(db, {
      fullName: "Soumya Sen",
      email: "soumya@example.com",
      role: "owner",
      scopeType: "property",
      scopeId: props[1],
      correlationId: "s6-oinv-1",
    });
    const ownerAcc = await acceptInvitation(db, {
      rawToken: ownerInv.rawToken,
      password: "OwnerPassword!123",
      correlationId: "s6-oinv-2",
    });

    // Prop 1 & Prop 2: Ready + Published; Prop 3: Remediation Required
    for (const idx of [0, 1]) {
      const { inspectionId } = await createInspection(db, {
        propertyId: props[idx],
        inspectionType: "readiness",
        inspectorAccountId: adminAccountId,
        correlationId: `s6-insp-${idx}`,
      });
      await addInspectionItem(db, { inspectionId, roomOrAsset: "Main Hall", conditionRating: "good" });
      await completeInspectionAndAssessReadiness(db, {
        inspectionId,
        actorAccountId: adminAccountId,
        correlationId: `s6-insp-c-${idx}`,
      });
      const { listingId } = await createListingDraft(db, {
        propertyId: props[idx],
        publicSlug: `joka-greens-home-${idx + 1}`,
        headline: `Verified 2 BHK in Joka Greens, choice ${idx + 1}`,
        description: "Ready for family occupancy.",
        monthlyRentPaise: 2000000,
        securityDepositPaise: 4000000,
        availableFrom: "2027-01-01",
        actorAccountId: adminAccountId,
        correlationId: `s6-list-${idx}`,
      });
      await ownerSaysYes(db, adminAccountId, "listing", listingId);
      await publishListing(db, {
        listingId,
        actorAccountId: adminAccountId,
        correlationId: `s6-pub-${idx}`,
      });
    }

    // Prop 3: Urgent defect blocks listing
    const { inspectionId: remInsp } = await createInspection(db, {
      propertyId: props[2],
      inspectionType: "readiness",
      inspectorAccountId: adminAccountId,
      correlationId: "s6-rem-1",
    });
    await addInspectionItem(db, { inspectionId: remInsp, roomOrAsset: "Bathroom", conditionRating: "urgent_defect" });
    const remAssess = await completeInspectionAndAssessReadiness(db, {
      inspectionId: remInsp,
      actorAccountId: adminAccountId,
      correlationId: "s6-rem-2",
    });
    expect(remAssess.readinessStatus).toBe("remediation_required");

    // F43: Offboard Property 2 -> withdraws listing, terminates agreement, revokes owner grant
    const offRes = await offboardOwnerManagement(db, {
      propertyId: props[1],
      ownerPersonId,
      reason: "Owner sold apartment",
      actorAccountId: adminAccountId,
      correlationId: "s6-off-1",
    });
    expect(offRes.terminatedAgreements).toBe(1);
    expect(offRes.withdrawnListings).toBe(1);
    expect(offRes.revokedGrants).toBe(1);
    expect(
      await hasScopedAccess(db, ownerAcc.accountId, ["owner"], {
        scopeType: "property",
        scopeId: props[1],
      })
    ).toBe(false);

    // Only Prop 1 remains in public listings
    const pubListings = await getPublicListings(db);
    expect(pubListings.length).toBe(1);

    // Prop 4 & Prop 5: the tenants lived there before Ibhan took over
    await db.query(`UPDATE management_agreements SET effective_from = '2027-06-01' WHERE property_id = ANY($1::uuid[])`, [[props[3], props[4]]]);
    const leaseDoc = await uploadPrivateDocument(db, vault, {
      classification: "agreement",
      ownerEntityType: "property",
      ownerEntityId: props[3],
      originalFilename: "lease-4.pdf",
      mimeType: "application/pdf",
      bytes: Buffer.from("Lease 4"),
      uploadedByAccountId: adminAccountId,
      correlationId: "s6-ldoc-4",
    });
    const { inspectionId: mi4 } = await createInspection(db, {
      propertyId: props[3],
      inspectionType: "move_in",
      inspectorAccountId: adminAccountId,
      correlationId: "s6-mi-4",
    });
    const t4Person = (
      await db.query<{ id: string }>(
        `INSERT INTO persons (full_name, email) VALUES ('Tenant Four', 't4@example.com') RETURNING id`
      )
    ).rows[0].id;
    const { tenancyId: ten4 } = await activateTenancy(db, {
      propertyId: props[3],
      primaryTenantPersonId: t4Person,
      agreementDocumentId: leaseDoc.documentId,
      moveInInspectionId: mi4,
      startDate: "2027-01-01",
      endDate: "2027-11-30",
      monthlyRentPaise: 2000000,
      securityDepositPaise: 4000000,
      actorAccountId: adminAccountId,
      correlationId: "s6-ten-4",
    });
    await recordOwnerAnswer(db, { accountId: adminAccountId, correlationId: "s6-ten-4-ok" }, { target: "tenant", id: ten4, decision: "approved", note: "By phone" });

    // Rent charge + partial payment (leaves arrears)
    const { chargeId: ch4 } = await generateRentCharge(db, {
      tenancyId: ten4,
      propertyId: props[3],
      periodKey: "2027-01",
      dueDate: "2027-01-05",
      amountPaise: 2000000,
      actorAccountId: adminAccountId,
      correlationId: "s6-chg-4",
    });
    await recordAndReconcilePayment(db, {
      tenancyId: ten4,
      propertyId: props[3],
      chargeId: ch4,
      providerTxnRef: "S6-UTR-4",
      amountPaise: 1500000,
      actorAccountId: adminAccountId,
      correlationId: "s6-pay-4",
    });

    // Multi-trade request on Prop 4
    const { requestId: sr4 } = await createServiceRequest(db, {
      propertyId: props[3],
      tenancyId: ten4,
      requesterAccountId: adminAccountId,
      category: "plumbing_electrical",
      description: "Leaking pipe + faulty switch",
      priority: "urgent",
      correlationId: "s6-sr-4",
    });
    const { vendorId: vPlumb } = await registerAndApproveVendor(db, {
      legalName: "Pilot Plumbing Co",
      displayName: "Pilot Plumbing",
      serviceCategories: ["plumbing"],
      coverageLocalities: ["Joka"],
      adminAccountId,
      correlationId: "s6-vp",
    });
    const { workOrderId: wo4 } = await createAndAssignWorkOrder(db, {
      requestId: sr4,
      propertyId: props[3],
      trade: "plumbing",
      scopeSummary: "Fix pipe",
      vendorId: vPlumb,
      actorAccountId: adminAccountId,
      correlationId: "s6-wo-4",
    });
    await submitAndDecideQuote(db, {
      workOrderId: wo4,
      vendorId: vPlumb,
      revision: 1,
      amountPaise: 100000,
      scopeText: "Pipe seal",
      approverAccountId: adminAccountId,
      decision: "approved",
      correlationId: "s6-q-4",
    });
    await submitCompletionAndQa(db, {
      workOrderId: wo4,
      submittedByAccountId: ownerAcc.accountId,
      qaReviewerAccountId: adminAccountId,
      qaOutcome: "passed",
      correlationId: "s6-qa-4",
    });
    await approveVendorInvoice(db, {
      vendorId: vPlumb,
      workOrderId: wo4,
      invoiceNumber: "S6-INV-1",
      amountPaise: 100000,
      actorAccountId: adminAccountId,
      correlationId: "s6-inv-4",
    });
    await closeServiceRequest(db, {
      requestId: sr4,
      resolutionNotes: "Completed",
      actorAccountId: adminAccountId,
      correlationId: "s6-close-4",
    });

    const stmt = await generateOwnerStatement(db, {
      propertyId: props[3],
      ownerPersonId,
      periodKey: "2027-01",
      managementFeePercent: 10,
      actorAccountId: adminAccountId,
      correlationId: "s6-stmt-4",
    });
    // Gross 15,000 INR - 1,000 INR expense - 1,500 INR fee = 12,500 INR (1,250,000 paise)
    expect(stmt.netPayablePaise).toBe(1250000);

    // Prop 5: Overdue preventive schedule + tenanted -> exit with disputed deposit
    await createPreventiveTask(db, {
      propertyId: props[4],
      taskType: "electrical_audit",
      periodKey: "2026-Q4",
      dueDate: "2026-12-01",
    });
    const { inspectionId: mi5 } = await createInspection(db, {
      propertyId: props[4],
      inspectionType: "move_in",
      inspectorAccountId: adminAccountId,
      correlationId: "s6-mi-5",
    });
    // Each flat has its own rent agreement.
    const leaseDoc5 = await uploadPrivateDocument(db, vault, {
      classification: "agreement",
      ownerEntityType: "property",
      ownerEntityId: props[4],
      originalFilename: "lease-5.pdf",
      mimeType: "application/pdf",
      bytes: Buffer.from("Lease 5"),
      uploadedByAccountId: adminAccountId,
      correlationId: "s6-ldoc-5",
    });
    const { tenancyId: ten5 } = await activateTenancy(db, {
      propertyId: props[4],
      primaryTenantPersonId: t4Person,
      agreementDocumentId: leaseDoc5.documentId,
      moveInInspectionId: mi5,
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      monthlyRentPaise: 1800000,
      securityDepositPaise: 3600000,
      actorAccountId: adminAccountId,
      correlationId: "s6-ten-5",
    });
    await recordOwnerAnswer(db, { accountId: adminAccountId, correlationId: "s6-ten-5-ok" }, { target: "tenant", id: ten5, decision: "approved", note: "By phone" });
    await db.query(`UPDATE deposit_obligations SET received_paise = 3600000, status = 'held' WHERE tenancy_id = $1`, [
      ten5,
    ]);
    const exit5 = await processTenancyExit(db, {
      tenancyId: ten5,
      moveOutInspectionId: mi5,
      keysReturned: true,
      approvedDeductionsPaise: 100000,
      disputedPaise: 200000,
      actorAccountId: adminAccountId,
      correlationId: "s6-exit-5",
    });
    expect(exit5.refundBalancePaise).toBe(3300000);

    // F45: Notifications (opt-out suppressed, normal delivered, failure recorded)
    const suppressed = await queueNotification(db, {
      personId: ownerPersonId,
      channel: "email",
      purpose: "rent_reminder",
      templateKey: "rent_due",
      subject: "Suppressed",
      bodyPreview: "Should not send",
      optedOut: true,
      idempotencyKey: "s6-notif-sup",
      correlationId: "s6-n-1",
    });
    expect(suppressed.suppressed).toBe(true);

    const queued = await queueNotification(db, {
      personId: ownerPersonId,
      channel: "email",
      purpose: "statement_ready",
      templateKey: "owner_statement",
      subject: "January Statement Ready",
      bodyPreview: "Your net payable is INR 12,500.",
      idempotencyKey: "s6-notif-ok",
      correlationId: "s6-n-2",
    });
    expect(queued.suppressed).toBe(false);

    const notifAdapter = new MockNotificationAdapter();
    const outboxRes = await processOutboxBatch(db, {
      "notification.send": createNotificationOutboxHandler(db, notifAdapter),
    });
    expect(outboxRes.succeeded).toBe(1);
    expect(notifAdapter.sent.length).toBe(1);

    // F47: Authorised CSV Exports
    const ownerCsv = await exportAuthorisedCsv(db, {
      type: "owner_statements",
      requestingAccountId: ownerAcc.accountId,
      requestingPersonId: ownerPersonId,
      correlationId: "s6-exp-1",
    });
    expect(ownerCsv.csv).toContain("1250000");

    await expect(
      exportAuthorisedCsv(db, {
        type: "admin_audit",
        requestingAccountId: ownerAcc.accountId,
        requestingPersonId: ownerPersonId,
        correlationId: "s6-exp-2",
      })
    ).rejects.toThrow("FORBIDDEN");

    const adminAuditCsv = await exportAuthorisedCsv(db, {
      type: "admin_audit",
      requestingAccountId: adminAccountId,
      requestingPersonId: adminAccountId,
      correlationId: "s6-exp-3",
    });
    expect(adminAuditCsv.csv).toContain("owner.offboarded");

    // T24: Verify KPI totals directly against DB
    const kpiProps = await db.query<{ active: string; occupied: string }>(
      `SELECT COUNT(*) FILTER (WHERE occupancy_status <> 'archived')::text AS active,
              COUNT(*) FILTER (WHERE occupancy_status = 'occupied')::text AS occupied
       FROM properties`
    );
    expect(Number(kpiProps.rows[0].active)).toBe(4); // 5 created, 1 offboarded/archived
    expect(Number(kpiProps.rows[0].occupied)).toBe(1); // Prop 4 active, Prop 5 exited

    const overduePrev = await db.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM recurring_schedules WHERE status IN ('due', 'overdue') AND due_date < CURRENT_DATE`
    );
    expect(Number(overduePrev.rows[0].cnt)).toBe(1);
  });
});
