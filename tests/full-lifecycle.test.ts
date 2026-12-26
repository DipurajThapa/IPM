import { addPhoto } from "./photo";
import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDbClient, runMigrations, type DbClient } from "@/db/client";
import { acceptInvitation, createPersonAndInvitation } from "@/lib/auth";
import { submitEnquiry, convertLeadToPerson } from "@/lib/leads";
import {
  activateManagementAgreement,
  addOwnershipRecord,
  createComplex,
  createManagementAgreementDraft,
  createPropertyDraft,
  verifyOwnership,
} from "@/lib/properties";
import {
  acceptApplicationAndReserve,
  addInspectionItem,
  completeInspectionAndAssessReadiness,
  createInspection,
  createListingDraft,
  getPublicListings,
  publishListing,
  scheduleAppointment,
  submitApplication,
} from "@/lib/rentals";
import {
  activateTenancy,
  generateRentCharge,
  processTenancyExit,
  recordAndReconcilePayment,
  reversePayment,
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
import { LocalVaultAdapter, uploadPrivateDocument } from "@/lib/vault";

/** The owner reads it and says yes, as staff write it down. */
async function ownerSaysYes(db: DbClient, accountId: string, target: "listing" | "application", id: string) {
  const actor = { accountId, correlationId: "owner-yes" };
  if (target === "listing") await addPhoto(db, id);
  await sendToOwner(db, actor, { target, id, summary: "Papers checked." });
  await recordOwnerAnswer(db, actor, { target, id, decision: "approved", note: "By phone" });
}

describe("one flat from readiness to move-out", () => {
  let db: DbClient;
  let vaultDir: string;
  let vault: LocalVaultAdapter;
  let adminAccountId: string;
  let ownerPersonId: string;
  let propertyId: string;

  beforeEach(async () => {
    db = await createDbClient({ dataDir: "memory://" });
    await runMigrations(db);
    vaultDir = fs.mkdtempSync(path.join(os.tmpdir(), "ipm-pilot-vault-"));
    vault = new LocalVaultAdapter(vaultDir);

    const adminInv = await createPersonAndInvitation(db, {
      fullName: "Pilot Operator",
      email: "admin@ipm.local",
      role: "admin",
      scopeType: "global",
      correlationId: "pilot-1",
    });
    adminAccountId = (
      await acceptInvitation(db, {
        rawToken: adminInv.rawToken,
        password: "AdminPassword!123",
        correlationId: "pilot-2",
      })
    ).accountId;

    const lead = await submitEnquiry(db, {
      idempotencyKey: "pilot-owner-1",
      source: "website_owner",
      intent: "owner_management",
      fullName: "Debashis Mukherjee",
      email: "debashis@example.com",
      locality: "Joka",
      consentGiven: true,
      correlationId: "pilot-3",
    });
    ownerPersonId = (
      await convertLeadToPerson(db, {
        leadId: lead.leadId,
        actorAccountId: adminAccountId,
        correlationId: "pilot-4",
      })
    ).personId;

    const { complexId } = await createComplex(db, {
      name: "Genexx Valley",
      locality: "Joka",
      addressLine: "Diamond Harbour Rd, Joka, Kolkata",
      actorAccountId: adminAccountId,
      correlationId: "pilot-5",
    });

    propertyId = (
      await createPropertyDraft(db, {
        complexId,
        blockTower: "Tower C",
        privateUnitRef: "C-704",
        bhk: 3,
        carpetAreaSqft: 1250,
        furnishing: "semi_furnished",
        actorAccountId: adminAccountId,
        correlationId: "pilot-6",
      })
    ).propertyId;

    const { ownershipId } = await addOwnershipRecord(db, {
      propertyId,
      personId: ownerPersonId,
      relationshipType: "owner",
      actorAccountId: adminAccountId,
      correlationId: "pilot-7",
    });
    await verifyOwnership(db, {
      ownershipId,
      decision: "verified",
      verifierAccountId: adminAccountId,
      correlationId: "pilot-8",
    });

    const signedDoc = await uploadPrivateDocument(db, vault, {
      classification: "agreement",
      ownerEntityType: "property",
      ownerEntityId: propertyId,
      originalFilename: "pma.pdf",
      mimeType: "application/pdf",
      bytes: Buffer.from("Signed PMA"),
      uploadedByAccountId: adminAccountId,
      correlationId: "pilot-9",
    });
    const { agreementId } = await createManagementAgreementDraft(db, {
      propertyId,
      ownerPersonId,
      serviceScope: "full_management",
      feeType: "percentage",
      feeValue: 10,
      signedDocumentId: signedDoc.documentId,
      actorAccountId: adminAccountId,
      correlationId: "pilot-10",
    });
    await activateManagementAgreement(db, {
      agreementId,
      actorAccountId: adminAccountId,
      correlationId: "pilot-11",
    });
  });

  afterEach(async () => {
    if (db) await db.close();
    if (vaultDir) fs.rmSync(vaultDir, { recursive: true, force: true });
  });

  it("executes complete lifecycle: readiness -> redacted listing -> reservation -> tenancy -> rent/reversal -> multi-trade QA -> statement -> exit", async () => {
    // 1. T04: Urgent defect blocks readiness & listing publication
    const { inspectionId: badInsp } = await createInspection(db, {
      propertyId,
      inspectionType: "readiness",
      inspectorAccountId: adminAccountId,
      correlationId: "p-insp-1",
    });
    await addInspectionItem(db, {
      inspectionId: badInsp,
      roomOrAsset: "Kitchen Sink",
      conditionRating: "urgent_defect",
      notes: "Major pipe leak",
    });
    const assess1 = await completeInspectionAndAssessReadiness(db, {
      inspectionId: badInsp,
      actorAccountId: adminAccountId,
      correlationId: "p-insp-2",
    });
    expect(assess1.readinessStatus).toBe("remediation_required");

    const { listingId } = await createListingDraft(db, {
      propertyId,
      publicSlug: "genexx-valley-3bhk-joka",
      headline: "Spacious 3 BHK Semi-Furnished Apartment in Joka",
      description: "Well-ventilated family apartment with club access.",
      monthlyRentPaise: 2200000, // INR 22,000
      securityDepositPaise: 4400000, // INR 44,000
      availableFrom: "2027-01-01",
      actorAccountId: adminAccountId,
      correlationId: "p-list-1",
    });

    await expect(
      publishListing(db, { listingId, actorAccountId: adminAccountId, correlationId: "p-list-2" })
    ).rejects.toThrow("PROPERTY_NOT_READY_FOR_PUBLICATION");

    // 2. Remediation passes -> publish redacted listing (T05)
    const { inspectionId: goodInsp } = await createInspection(db, {
      propertyId,
      inspectionType: "readiness",
      inspectorAccountId: adminAccountId,
      correlationId: "p-insp-3",
    });
    await addInspectionItem(db, {
      inspectionId: goodInsp,
      roomOrAsset: "Kitchen Sink",
      conditionRating: "good",
    });
    const assess2 = await completeInspectionAndAssessReadiness(db, {
      inspectionId: goodInsp,
      actorAccountId: adminAccountId,
      correlationId: "p-insp-4",
    });
    expect(assess2.readinessStatus).toBe("ready");

    await expect(publishListing(db, { listingId, actorAccountId: adminAccountId, correlationId: "p-list-3" })).rejects.toThrow("OWNER_APPROVAL_REQUIRED");
    await ownerSaysYes(db, adminAccountId, "listing", listingId);
    await publishListing(db, { listingId, actorAccountId: adminAccountId, correlationId: "p-list-3" });
    const pubRows = await getPublicListings(db, { locality: "Joka", bhk: 3 });
    expect(pubRows.length).toBe(1);
    // T05: Verify private unit/block/owner fields are absent from public projection
    const serialized = JSON.stringify(pubRows[0]);
    expect(serialized).not.toContain("C-704");
    expect(serialized).not.toContain("Tower C");
    expect(serialized).not.toContain("debashis@example.com");

    // 3. T06 & T14: Viewing appointment conflict check
    await scheduleAppointment(db, {
      appointmentType: "viewing",
      propertyId,
      startAt: "2026-12-28T10:00:00Z",
      endAt: "2026-12-28T11:00:00Z",
      correlationId: "p-appt-1",
    });
    await expect(
      scheduleAppointment(db, {
        appointmentType: "viewing",
        propertyId,
        startAt: "2026-12-28T10:30:00Z",
        endAt: "2026-12-28T11:30:00Z",
        correlationId: "p-appt-2",
      })
    ).rejects.toThrow("APPOINTMENT_CONFLICT");

    // 4. T07: Competing applications -> exclusive reservation
    const app1Person = (
      await db.query<{ id: string }>(
        `INSERT INTO persons (full_name, email) VALUES ('Applicant One', 'app1@example.com') RETURNING id`
      )
    ).rows[0].id;
    const app2Person = (
      await db.query<{ id: string }>(
        `INSERT INTO persons (full_name, email) VALUES ('Applicant Two', 'app2@example.com') RETURNING id`
      )
    ).rows[0].id;

    const { applicationId: app1Id } = await submitApplication(db, {
      listingId,
      applicantPersonId: app1Person,
      proposedRentPaise: 2200000,
      proposedMoveIn: "2027-01-01",
      consentGiven: true,
      correlationId: "p-app-1",
    });
    const { applicationId: app2Id } = await submitApplication(db, {
      listingId,
      applicantPersonId: app2Person,
      proposedRentPaise: 2200000,
      proposedMoveIn: "2027-01-01",
      consentGiven: true,
      correlationId: "p-app-2",
    });

    await ownerSaysYes(db, adminAccountId, "application", app1Id);
    await acceptApplicationAndReserve(db, {
      applicationId: app1Id,
      decidedByAccountId: adminAccountId,
      correlationId: "p-res-1",
    });
    await expect(
      acceptApplicationAndReserve(db, {
        applicationId: app2Id,
        decidedByAccountId: adminAccountId,
        correlationId: "p-res-2",
      })
    ).rejects.toThrow("RESERVATION_CONFLICT");

    // Listing disappears from public search once reserved
    expect((await getPublicListings(db)).length).toBe(0);

    // 5. T07: Tenancy activation + overlapping tenancy blocked
    const leaseDoc = await uploadPrivateDocument(db, vault, {
      classification: "agreement",
      ownerEntityType: "property",
      ownerEntityId: propertyId,
      originalFilename: "lease.pdf",
      mimeType: "application/pdf",
      bytes: Buffer.from("Signed Lease"),
      uploadedByAccountId: adminAccountId,
      correlationId: "p-lease-1",
    });
    const { tenancyId } = await activateTenancy(db, {
      propertyId,
      applicationId: app1Id,
      primaryTenantPersonId: app1Person,
      agreementDocumentId: leaseDoc.documentId,
      moveInInspectionId: goodInsp,
      startDate: "2027-01-01",
      endDate: "2027-11-30",
      monthlyRentPaise: 2200000,
      securityDepositPaise: 4400000,
      actorAccountId: adminAccountId,
      correlationId: "p-ten-1",
    });

    await expect(
      activateTenancy(db, {
        propertyId,
        primaryTenantPersonId: app2Person,
        agreementDocumentId: leaseDoc.documentId,
        moveInInspectionId: goodInsp,
        startDate: "2027-02-01",
        endDate: "2027-12-31",
        monthlyRentPaise: 2200000,
        securityDepositPaise: 4400000,
        actorAccountId: adminAccountId,
        correlationId: "p-ten-2",
      })
    ).rejects.toThrow("OVERLAPPING_TENANCY_CONFLICT");

    // Record deposit receipt
    await db.query(`UPDATE deposit_obligations SET received_paise = 4400000, status = 'held' WHERE tenancy_id = $1`, [
      tenancyId,
    ]);

    // 6. T09 & T17: Idempotent rent charge, partial payment, duplicate txn, reversal & immutable ledger
    const ch1 = await generateRentCharge(db, {
      tenancyId,
      propertyId,
      periodKey: "2027-01",
      dueDate: "2027-01-05",
      amountPaise: 2200000,
      actorAccountId: adminAccountId,
      correlationId: "p-chg-1",
    });
    const chDup = await generateRentCharge(db, {
      tenancyId,
      propertyId,
      periodKey: "2027-01",
      dueDate: "2027-01-05",
      amountPaise: 2200000,
      actorAccountId: adminAccountId,
      correlationId: "p-chg-2",
    });
    expect(ch1.created).toBe(true);
    expect(chDup.created).toBe(false);

    const pay1 = await recordAndReconcilePayment(db, {
      tenancyId,
      propertyId,
      chargeId: ch1.chargeId,
      providerTxnRef: "UTR-001",
      amountPaise: 1200000,
      actorAccountId: adminAccountId,
      correlationId: "p-pay-1",
    });
    expect(pay1.chargeStatus).toBe("partial");

    const payDup = await recordAndReconcilePayment(db, {
      tenancyId,
      propertyId,
      chargeId: ch1.chargeId,
      providerTxnRef: "UTR-001",
      amountPaise: 1200000,
      actorAccountId: adminAccountId,
      correlationId: "p-pay-2",
    });
    expect(payDup.duplicate).toBe(true);

    const pay2 = await recordAndReconcilePayment(db, {
      tenancyId,
      propertyId,
      chargeId: ch1.chargeId,
      providerTxnRef: "UTR-002",
      amountPaise: 1000000,
      actorAccountId: adminAccountId,
      correlationId: "p-pay-3",
    });
    expect(pay2.chargeStatus).toBe("paid");

    // Reversal test + immutable ledger trigger
    await reversePayment(db, {
      paymentId: pay2.paymentId,
      reason: "Bounced cheque",
      actorAccountId: adminAccountId,
      correlationId: "p-rev-1",
    });
    const chAfterRev = await db.query<{ status: string }>(`SELECT status FROM charges WHERE id = $1`, [
      ch1.chargeId,
    ]);
    expect(chAfterRev.rows[0].status).toBe("partial");
    await expect(db.query(`DELETE FROM ledger_entries`)).rejects.toThrow(/immutable/);

    // Re-pay to settle full 22,000 INR
    await recordAndReconcilePayment(db, {
      tenancyId,
      propertyId,
      chargeId: ch1.chargeId,
      providerTxnRef: "UTR-003",
      amountPaise: 1000000,
      actorAccountId: adminAccountId,
      correlationId: "p-pay-4",
    });

    // 7. T11-T16, T18, T21: Multi-trade service request, quotes, QA rework, invoice, statement
    const tenantInv = await createPersonAndInvitation(db, {
      fullName: "Applicant One",
      email: "app1@example.com",
      role: "tenant",
      scopeType: "tenancy",
      scopeId: tenancyId,
      correlationId: "p-tinv-1",
    });
    const tenantAcc = await acceptInvitation(db, {
      rawToken: tenantInv.rawToken,
      password: "TenantPassword!123",
      correlationId: "p-tinv-2",
    });

    const { requestId } = await createServiceRequest(db, {
      propertyId,
      tenancyId,
      requesterAccountId: tenantAcc.accountId,
      category: "plumbing_electrical",
      description: "Bathroom geyser leaking and tripping MCB",
      priority: "urgent",
      correlationId: "p-sr-1",
    });

    const { vendorId: plumbVendor } = await registerAndApproveVendor(db, {
      legalName: "Joka Plumbing Works",
      displayName: "Joka Plumbing",
      serviceCategories: ["plumbing"],
      coverageLocalities: ["Joka"],
      adminAccountId,
      correlationId: "p-ven-1",
    });
    const { vendorId: elecVendor } = await registerAndApproveVendor(db, {
      legalName: "South Kolkata Electricals",
      displayName: "SK Electricals",
      serviceCategories: ["electrical"],
      coverageLocalities: ["Joka"],
      adminAccountId,
      correlationId: "p-ven-2",
    });

    // T13: Trade mismatch rejected
    await expect(
      createAndAssignWorkOrder(db, {
        requestId,
        propertyId,
        trade: "electrical",
        scopeSummary: "Fix MCB",
        vendorId: plumbVendor,
        actorAccountId: adminAccountId,
        correlationId: "p-wo-err",
      })
    ).rejects.toThrow("VENDOR_TRADE_MISMATCH");

    const { workOrderId: woPlumb } = await createAndAssignWorkOrder(db, {
      requestId,
      propertyId,
      trade: "plumbing",
      scopeSummary: "Seal geyser inlet",
      vendorId: plumbVendor,
      actorAccountId: adminAccountId,
      correlationId: "p-wo-1",
    });
    const { workOrderId: woElec } = await createAndAssignWorkOrder(db, {
      requestId,
      propertyId,
      trade: "electrical",
      scopeSummary: "Replace MCB",
      vendorId: elecVendor,
      actorAccountId: adminAccountId,
      correlationId: "p-wo-2",
    });

    // T16: Quote approval & invoice cap
    await submitAndDecideQuote(db, {
      workOrderId: woPlumb,
      vendorId: plumbVendor,
      revision: 1,
      amountPaise: 150000, // INR 1,500
      scopeText: "Valve + labour",
      approverAccountId: adminAccountId,
      decision: "approved",
      correlationId: "p-q-1",
    });

    await submitAndDecideQuote(db, {
      workOrderId: woElec,
      vendorId: elecVendor,
      revision: 1,
      amountPaise: 50000,
      scopeText: "Check the wiring",
      approverAccountId: adminAccountId,
      decision: "approved",
      correlationId: "e-q-1",
    });

    // T21: Self-QA prohibited
    const techInv = await createPersonAndInvitation(db, {
      fullName: "Raju Plumber",
      email: "raju@plumb.local",
      role: "technician",
      scopeType: "work_order",
      scopeId: woPlumb,
      correlationId: "p-tech-1",
    });
    const techAcc = await acceptInvitation(db, {
      rawToken: techInv.rawToken,
      password: "TechPassword!123",
      correlationId: "p-tech-2",
    });

    await expect(
      submitCompletionAndQa(db, {
        workOrderId: woPlumb,
        submittedByAccountId: techAcc.accountId,
        qaReviewerAccountId: techAcc.accountId,
        qaOutcome: "passed",
        correlationId: "p-qa-err",
      })
    ).rejects.toThrow("SELF_QA_PROHIBITED");

    // T15: Rework keeps parent request open
    await submitCompletionAndQa(db, {
      workOrderId: woPlumb,
      submittedByAccountId: techAcc.accountId,
      qaReviewerAccountId: adminAccountId,
      qaOutcome: "rework_required",
      notes: "Still dripping",
      correlationId: "p-qa-1",
    });
    await expect(
      closeServiceRequest(db, {
        requestId,
        resolutionNotes: "Done",
        actorAccountId: adminAccountId,
        correlationId: "p-sr-close-err",
      })
    ).rejects.toThrow("OPEN_WORK_ORDERS_EXIST");

    // Both pass QA -> invoice within quote approved -> request closes -> owner statement reconciles
    await submitCompletionAndQa(db, {
      workOrderId: woPlumb,
      submittedByAccountId: techAcc.accountId,
      qaReviewerAccountId: adminAccountId,
      qaOutcome: "passed",
      correlationId: "p-qa-2",
    });
    await submitCompletionAndQa(db, {
      workOrderId: woElec,
      submittedByAccountId: techAcc.accountId,
      qaReviewerAccountId: adminAccountId,
      qaOutcome: "passed",
      correlationId: "p-qa-3",
    });

    await expect(
      approveVendorInvoice(db, {
        vendorId: plumbVendor,
        workOrderId: woPlumb,
        invoiceNumber: "INV-001",
        amountPaise: 200000, // Exceeds 150000 quote
        actorAccountId: adminAccountId,
        correlationId: "p-inv-err",
      })
    ).rejects.toThrow("INVOICE_EXCEEDS_APPROVED_QUOTE");

    await approveVendorInvoice(db, {
      vendorId: plumbVendor,
      workOrderId: woPlumb,
      invoiceNumber: "INV-001",
      amountPaise: 150000,
      actorAccountId: adminAccountId,
      correlationId: "p-inv-1",
    });

    await closeServiceRequest(db, {
      requestId,
      resolutionNotes: "Both plumbing and electrical verified.",
      actorAccountId: adminAccountId,
      correlationId: "p-sr-close",
    });

    const stmt = await generateOwnerStatement(db, {
      propertyId,
      ownerPersonId,
      periodKey: "2027-01",
      managementFeePercent: 10,
      actorAccountId: adminAccountId,
      correlationId: "p-stmt-1",
    });
    // Gross 22,000 INR - 1,500 INR expense - 2,200 INR (10% fee) = 18,300 INR (1,830,000 paise)
    expect(stmt.netPayablePaise).toBe(1830000);

    // 8. T23: Preventive maintenance idempotency
    const pm1 = await createPreventiveTask(db, {
      propertyId,
      taskType: "ac_servicing",
      periodKey: "2027-Q1",
      dueDate: "2027-03-15",
    });
    const pm2 = await createPreventiveTask(db, {
      propertyId,
      taskType: "ac_servicing",
      periodKey: "2027-Q1",
      dueDate: "2027-03-15",
    });
    expect(pm1.created).toBe(true);
    expect(pm2.created).toBe(false);

    // 9. T10: Tenancy exit -> deposit refund calculation + property vacant_not_ready (no auto-publish)
    const exitRes = await processTenancyExit(db, {
      tenancyId,
      moveOutInspectionId: goodInsp,
      keysReturned: true,
      approvedDeductionsPaise: 200000, // INR 2,000 painting deduction
      disputedPaise: 0,
      actorAccountId: adminAccountId,
      correlationId: "p-exit-1",
    });
    // The January rent was paid and they left before it began, so it goes back with the deposit.
    expect(exitRes).toEqual({ refundBalancePaise: 4200000 + 2200000, unusedRentPaise: 0 });
    expect((await getPublicListings(db)).length).toBe(0);
  });
});
