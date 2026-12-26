import fs from "fs";
import path from "path";
import { createDbClient, runMigrations } from "@/db/client";
import { acceptInvitation, createPersonAndInvitation } from "@/lib/auth";
import {
  activateManagementAgreement,
  addOwnershipRecord,
  createComplex,
  createManagementAgreementDraft,
  createPropertyDraft,
  verifyOwnership,
} from "@/lib/properties";
import { completeInspectionAndAssessReadiness, createInspection } from "@/lib/rentals";
import { recordOwnerAnswer } from "@/lib/owner-decisions";
import { activateTenancy, generateRentCharge } from "@/lib/tenancy-finance";
import {
  createAndAssignWorkOrder,
  createServiceRequest,
  generateOwnerStatement,
  registerAndApproveVendor,
} from "@/lib/service-ops";
import { LocalVaultAdapter, uploadPrivateDocument } from "@/lib/vault";

async function main() {
  if (process.env.IPM_ENV === "production") {
    throw new Error("Refusing to run synthetic E2E seed in production.");
  }

  const db = await createDbClient();
  await runMigrations(db);

  try {
    const exists = await db.query(`SELECT id FROM accounts WHERE email = 'e2e-admin@ipm.local' LIMIT 1`);
    if (exists.rows[0]) {
      console.log("E2E seed data already present.");
      return;
    }

    const vault = new LocalVaultAdapter(path.join(process.cwd(), ".vault"));

    // 1. Admin
    const admInv = await createPersonAndInvitation(db, {
      fullName: "E2E Admin",
      email: "e2e-admin@ipm.local",
      role: "admin",
      scopeType: "global",
      correlationId: "e2e-seed-1",
    });
    const adm = await acceptInvitation(db, {
      rawToken: admInv.rawToken,
      password: "E2eAdminPassword!123",
      correlationId: "e2e-seed-2",
    });

    // 2. Complex + Property + Ownership + Agreement + Inspection
    const { complexId } = await createComplex(db, {
      name: "E2E Residency",
      locality: "Joka",
      addressLine: "Diamond Harbour Road, Joka",
      actorAccountId: adm.accountId,
      correlationId: "e2e-seed-3",
    });
    const { propertyId } = await createPropertyDraft(db, {
      complexId,
      blockTower: "B",
      privateUnitRef: "B-101",
      bhk: 2,
      actorAccountId: adm.accountId,
      correlationId: "e2e-seed-4",
    });

    // 3. Owner
    const ownInv = await createPersonAndInvitation(db, {
      fullName: "E2E Owner",
      email: "e2e-owner@ipm.local",
      role: "owner",
      scopeType: "property",
      scopeId: propertyId,
      correlationId: "e2e-seed-5",
    });
    const own = await acceptInvitation(db, {
      rawToken: ownInv.rawToken,
      password: "E2eOwnerPassword!123",
      correlationId: "e2e-seed-6",
    });

    const { ownershipId } = await addOwnershipRecord(db, {
      propertyId,
      personId: own.personId,
      relationshipType: "owner",
      actorAccountId: adm.accountId,
      correlationId: "e2e-seed-7",
    });
    await verifyOwnership(db, {
      ownershipId,
      decision: "verified",
      verifierAccountId: adm.accountId,
      correlationId: "e2e-seed-8",
    });

    const doc = await uploadPrivateDocument(db, vault, {
      classification: "agreement",
      ownerEntityType: "property",
      ownerEntityId: propertyId,
      originalFilename: "e2e-pma.pdf",
      mimeType: "application/pdf",
      bytes: Buffer.from("E2E Signed PMA"),
      uploadedByAccountId: adm.accountId,
      correlationId: "e2e-seed-9",
    });
    const { agreementId } = await createManagementAgreementDraft(db, {
      propertyId,
      ownerPersonId: own.personId,
      serviceScope: "full_management",
      feeType: "percentage",
      feeValue: 10,
      signedDocumentId: doc.documentId,
      actorAccountId: adm.accountId,
      correlationId: "e2e-seed-10",
    });
    await activateManagementAgreement(db, {
      agreementId,
      actorAccountId: adm.accountId,
      correlationId: "e2e-seed-11",
    });

    const { inspectionId } = await createInspection(db, {
      propertyId,
      inspectionType: "readiness",
      inspectorAccountId: adm.accountId,
      correlationId: "e2e-seed-12",
    });
    await completeInspectionAndAssessReadiness(db, {
      inspectionId,
      actorAccountId: adm.accountId,
      correlationId: "e2e-seed-13",
    });

    // 4. Tenant + Tenancy + Charge. This tenant lived here before Ibhan took over.
    await db.query(`UPDATE management_agreements SET effective_from = '2027-01-02' WHERE id = $1`, [agreementId]);
    const tenPersonRes = await db.query<{ id: string }>(
      `INSERT INTO persons (full_name, email) VALUES ('E2E Tenant', 'e2e-tenant@ipm.local') RETURNING id`
    );
    const tenPersonId = tenPersonRes.rows[0].id;
    const { tenancyId } = await activateTenancy(db, {
      propertyId,
      primaryTenantPersonId: tenPersonId,
      agreementDocumentId: doc.documentId,
      moveInInspectionId: inspectionId,
      startDate: "2027-01-01",
      endDate: "2027-12-31",
      monthlyRentPaise: 2000000,
      securityDepositPaise: 4000000,
      actorAccountId: adm.accountId,
      correlationId: "e2e-seed-14",
    });
    await recordOwnerAnswer(db, { accountId: adm.accountId, correlationId: "e2e-seed-14-ok" }, { target: "tenant", id: tenancyId, decision: "approved", note: "By phone" });
    const tenInv = await createPersonAndInvitation(db, {
      fullName: "E2E Tenant",
      email: "e2e-tenant@ipm.local",
      role: "tenant",
      scopeType: "tenancy",
      scopeId: tenancyId,
      correlationId: "e2e-seed-15",
    });
    await acceptInvitation(db, {
      rawToken: tenInv.rawToken,
      password: "E2eTenantPassword!123",
      correlationId: "e2e-seed-16",
    });

    await generateRentCharge(db, {
      tenancyId,
      propertyId,
      periodKey: "2027-01",
      dueDate: "2027-01-05",
      amountPaise: 2000000,
      actorAccountId: adm.accountId,
      correlationId: "e2e-seed-17",
    });

    // 5. Vendor + Service Request + Assigned Work Order + Statement
    const { vendorId, organisationId } = await registerAndApproveVendor(db, {
      legalName: "E2E Plumbing Services",
      displayName: "E2E Plumbing",
      serviceCategories: ["plumbing"],
      coverageLocalities: ["Joka"],
      adminAccountId: adm.accountId,
      correlationId: "e2e-seed-18",
    });
    const venInv = await createPersonAndInvitation(db, {
      fullName: "E2E Vendor Manager",
      email: "e2e-vendor@ipm.local",
      role: "vendor_manager",
      scopeType: "organisation",
      scopeId: organisationId,
      correlationId: "e2e-seed-19",
    });
    await acceptInvitation(db, {
      rawToken: venInv.rawToken,
      password: "E2eVendorPassword!123",
      correlationId: "e2e-seed-20",
    });

    const { requestId } = await createServiceRequest(db, {
      propertyId,
      tenancyId,
      requesterAccountId: adm.accountId,
      category: "plumbing",
      description: "Initial E2E plumbing check",
      priority: "standard",
      correlationId: "e2e-seed-21",
    });
    await createAndAssignWorkOrder(db, {
      requestId,
      propertyId,
      trade: "plumbing",
      scopeSummary: "E2E Plumbing Fix",
      vendorId,
      actorAccountId: adm.accountId,
      correlationId: "e2e-seed-22",
    });

    await generateOwnerStatement(db, {
      propertyId,
      ownerPersonId: own.personId,
      periodKey: "2027-01",
      managementFeePercent: 10,
      actorAccountId: adm.accountId,
      correlationId: "e2e-seed-23",
    });

    // Ensure .vault directory exists cleanly
    fs.mkdirSync(path.join(process.cwd(), ".vault"), { recursive: true });
    console.log("E2E seed data created successfully.");
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error("E2E seed failed:", err);
  process.exit(1);
});
