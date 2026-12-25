import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDbClient, runMigrations, type DbClient } from "@/db/client";
import { acceptInvitation, authenticateWithPassword, createPersonAndInvitation, resolveSession } from "@/lib/auth";
import {
  addPropertyAsset,
  createComplex,
  createPropertyDraft,
  listPropertyAssets,
  updateKeyCustody,
} from "@/lib/properties";
import {
  completeInspectionAndAssessReadiness,
  createInspection,
  resolveRemediationAndReady,
} from "@/lib/rentals";
import {
  activateTenancy,
  recordTenancyNotice,
} from "@/lib/tenancy-finance";
import {
  closeServiceRequest,
  completePreventiveTask,
  createAndAssignWorkOrder,
  createPreventiveTask,
  createServiceRequest,
  markOverduePreventiveTasks,
  offboardVendor,
  registerAndApproveVendor,
  reopenServiceRequest,
  triageServiceRequest,
} from "@/lib/service-ops";
import { recordOwnerAnswer } from "@/lib/owner-decisions";
import { chargeRent, proposeRenewal } from "@/lib/rent";
import { upsertRuleConfig } from "@/lib/rules";
import { createZohoAdapterFromEnv, LiveZohoCrmAdapter } from "@/lib/integrations/zoho-crm";
import { createVaultAdapterFromEnv, LocalVaultAdapter, S3StorageAdapter, uploadPrivateDocument } from "@/lib/vault";
import fs from "fs";
import os from "os";
import path from "path";

describe("day-to-day operations", () => {
  let db: DbClient;
  let adminAccountId: string;
  let vaultDir: string;
  let vault: LocalVaultAdapter;

  beforeEach(async () => {
    db = await createDbClient({ dataDir: "memory://" });
    await runMigrations(db);
    vaultDir = fs.mkdtempSync(path.join(os.tmpdir(), "ipm-p0-vault-"));
    vault = new LocalVaultAdapter(vaultDir);

    const inv = await createPersonAndInvitation(db, {
      fullName: "P0 Admin",
      email: "p0-admin@ipm.local",
      role: "admin",
      scopeType: "global",
      correlationId: "p0-init-1",
    });
    adminAccountId = (
      await acceptInvitation(db, {
        rawToken: inv.rawToken,
        password: "P0AdminPassword!123",
        correlationId: "p0-init-2",
      })
    ).accountId;
  });

  afterEach(async () => {
    if (db) await db.close();
    if (vaultDir) fs.rmSync(vaultDir, { recursive: true, force: true });
  });

  it("handles keys, remediation, triage, vendors, reopening, preventive visits, notice and rules", async () => {
    // F50: Configure dynamic SLA rule and verify version increment
    const r1 = await upsertRuleConfig(db, {
      ruleKey: "sla_hours_by_priority",
      valueJson: { emergency: 2, urgent: 12, standard: 48, preventive: 120 },
      actorAccountId: adminAccountId,
      correlationId: "p0-rule-1",
    });
    expect(r1.version).toBe(1);

    const { complexId } = await createComplex(db, {
      name: "P0 Residency",
      locality: "Joka",
      addressLine: "Joka Rd",
      actorAccountId: adminAccountId,
      correlationId: "p0-c-1",
    });
    const { propertyId } = await createPropertyDraft(db, {
      complexId,
      privateUnitRef: "201",
      bhk: 2,
      actorAccountId: adminAccountId,
      correlationId: "p0-p-1",
    });

    // F11: Property inventory & key custody masking
    const { assetId } = await addPropertyAsset(db, {
      propertyId,
      assetType: "key_set",
      label: "Main Door Key Set A",
      custodyHolder: "IPM Joka Desk",
      restrictedAccessNote: "Lockbox code 4491",
      actorAccountId: adminAccountId,
      correlationId: "p0-asset-1",
    });
    await updateKeyCustody(db, {
      assetId,
      propertyId,
      custodyHolder: "Resident Manager Ravi",
      actorAccountId: adminAccountId,
      correlationId: "p0-asset-2",
    });
    const adminAssets = await listPropertyAssets(db, propertyId, true);
    const ownerAssets = await listPropertyAssets(db, propertyId, false);
    expect((adminAssets[0] as { restricted_access_note?: string }).restricted_access_note).toBe("Lockbox code 4491");
    expect((ownerAssets[0] as { restricted_access_note?: string }).restricted_access_note).toBeUndefined();

    // F12: Remediation gate blocks ready while emergency request open, succeeds once closed
    const { inspectionId } = await createInspection(db, {
      propertyId,
      inspectionType: "readiness",
      inspectorAccountId: adminAccountId,
      correlationId: "p0-insp-1",
    });
    await completeInspectionAndAssessReadiness(db, {
      inspectionId,
      actorAccountId: adminAccountId,
      correlationId: "p0-insp-2",
    });
    const { requestId: emReq } = await createServiceRequest(db, {
      propertyId,
      requesterAccountId: adminAccountId,
      category: "electrical",
      description: "Exposed live wire in main panel",
      priority: "emergency",
      correlationId: "p0-em-1",
    });
    await expect(
      resolveRemediationAndReady(db, { propertyId, actorAccountId: adminAccountId, correlationId: "p0-rem-err" })
    ).rejects.toThrow("OPEN_REMEDIATION_REQUESTS_EXIST");

    // F28: Triage sets liability + SLA from F50 rule, then close & F38 reopen
    const triaged = await triageServiceRequest(db, {
      requestId: emReq,
      priority: "emergency",
      liability: "owner",
      liabilityReason: "Pre-tenancy electrical remediation",
      actorAccountId: adminAccountId,
      correlationId: "p0-triage-1",
    });
    expect(triaged.slaDueAt).toBeTruthy();

    await closeServiceRequest(db, {
      requestId: emReq,
      resolutionNotes: "Panel fixed",
      actorAccountId: adminAccountId,
      correlationId: "p0-close-1",
    });
    await resolveRemediationAndReady(db, {
      propertyId,
      actorAccountId: adminAccountId,
      correlationId: "p0-rem-ok",
    });

    await reopenServiceRequest(db, {
      requestId: emReq,
      reason: "Breaker tripped again",
      actorAccountId: adminAccountId,
      correlationId: "p0-reopen-1",
    });
    const srRow = await db.query<{ status: string }>(`SELECT status FROM service_requests WHERE id = $1`, [emReq]);
    expect(srRow.rows[0].status).toBe("reopened");

    // F30: Vendor offboarding revokes access & reassigns open work orders
    const { vendorId: v1, organisationId: org1 } = await registerAndApproveVendor(db, {
      legalName: "Old Vendor Ltd",
      displayName: "Old Vendor",
      serviceCategories: ["electrical"],
      coverageLocalities: ["Joka"],
      adminAccountId,
      correlationId: "p0-v1",
    });
    const { vendorId: v2 } = await registerAndApproveVendor(db, {
      legalName: "New Vendor Ltd",
      displayName: "New Vendor",
      serviceCategories: ["electrical"],
      coverageLocalities: ["Joka"],
      adminAccountId,
      correlationId: "p0-v2",
    });
    const vmInv = await createPersonAndInvitation(db, {
      fullName: "Old Vendor Mgr",
      email: "oldvm@vendor.local",
      role: "vendor_manager",
      scopeType: "organisation",
      scopeId: org1,
      correlationId: "p0-vm-1",
    });
    await acceptInvitation(db, {
      rawToken: vmInv.rawToken,
      password: "VendorPass!123",
      correlationId: "p0-vm-2",
    });
    const vmLogin = await authenticateWithPassword(db, {
      email: "oldvm@vendor.local",
      password: "VendorPass!123",
      correlationId: "p0-vm-3",
    });

    const { workOrderId: woId } = await createAndAssignWorkOrder(db, {
      requestId: emReq,
      propertyId,
      trade: "electrical",
      scopeSummary: "Inspect breaker",
      vendorId: v1,
      actorAccountId: adminAccountId,
      correlationId: "p0-wo-1",
    });

    const offRes = await offboardVendor(db, {
      vendorId: v1,
      reassignToVendorId: v2,
      reason: "SLA breaches",
      actorAccountId: adminAccountId,
      correlationId: "p0-voff-1",
    });
    expect(offRes.reassignedOrders).toBe(1);
    expect(offRes.revokedAccounts).toBe(1);
    expect(await resolveSession(db, vmLogin.sessionToken)).toBeNull();
    const woAfter = await db.query<{ vendor_id: string }>(`SELECT vendor_id FROM work_orders WHERE id = $1`, [woId]);
    expect(woAfter.rows[0].vendor_id).toBe(v2);

    // F39: Preventive task overdue scan & completion
    const { taskId } = await createPreventiveTask(db, {
      propertyId,
      taskType: "plumbing_check",
      periodKey: "2026-Q4",
      dueDate: "2026-12-01",
    });
    expect(await markOverduePreventiveTasks(db)).toBe(1);
    await completePreventiveTask(db, {
      taskId,
      linkedInspectionId: inspectionId,
      actorAccountId: adminAccountId,
      correlationId: "p0-prev-1",
    });

    // F42: Tenancy notice & renewal
    const tPerson = (
      await db.query<{ id: string }>(`INSERT INTO persons (full_name, email) VALUES ('Renew Tenant', 'ren@example.com') RETURNING id`)
    ).rows[0].id;
    const leaseDoc = await uploadPrivateDocument(db, vault, {
      classification: "agreement",
      ownerEntityType: "property",
      ownerEntityId: propertyId,
      originalFilename: "lease.pdf",
      mimeType: "application/pdf",
      bytes: Buffer.from("Lease"),
      uploadedByAccountId: adminAccountId,
      correlationId: "p0-doc-1",
    });
    await db.query(
      `INSERT INTO management_agreements (property_id, owner_person_id, service_scope, fee_type, fee_value, status, effective_from) VALUES ($1, $2, 'full_management', 'percentage', 8, 'active', '2026-06-01')`,
      [propertyId, tPerson]
    );
    const { tenancyId } = await activateTenancy(db, {
      propertyId,
      primaryTenantPersonId: tPerson,
      agreementDocumentId: leaseDoc.documentId,
      moveInInspectionId: inspectionId,
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      monthlyRentPaise: 1800000,
      securityDepositPaise: 3600000,
      actorAccountId: adminAccountId,
      correlationId: "p0-ten-1",
    });
    await recordOwnerAnswer(db, { accountId: adminAccountId, correlationId: "p0-ten-1-ok" }, { target: "tenant", id: tenancyId, decision: "approved", note: "By phone" });
    const { renewalId } = await proposeRenewal(db, {
      tenancyId,
      newEndDate: "2027-12-31",
      newMonthlyRentPaise: 1950000,
      actorAccountId: adminAccountId,
      correlationId: "p0-ten-3",
    });
    const tenancyNow = async () =>
      (await db.query<{ status: string; end: string; rent: string }>(`SELECT status, end_date::text AS end, monthly_rent_paise::text AS rent FROM tenancies WHERE id = $1`, [tenancyId])).rows[0];
    expect(await tenancyNow()).toEqual({ status: "active", end: "2026-12-31", rent: "1800000" });
    await recordOwnerAnswer(db, { accountId: adminAccountId, correlationId: "p0-ten-4" }, { target: "renewal", id: renewalId, decision: "approved", note: "By phone" });
    expect(await tenancyNow()).toEqual({ status: "active", end: "2027-12-31", rent: "1800000" });
    // Notice closes the door on renewing.
    await recordTenancyNotice(db, { tenancyId, reason: "Leaving next year", actorAccountId: adminAccountId, correlationId: "p0-ten-2" });
    await expect(proposeRenewal(db, { tenancyId, newEndDate: "2028-12-31", newMonthlyRentPaise: 2000000, actorAccountId: adminAccountId, correlationId: "p0-ten-5" })).rejects.toThrow("TENANCY_ON_NOTICE");
    const months = [];
    for (const periodKey of ["2026-12", "2027-01"]) {
      const { chargeId } = await chargeRent(db, { tenancyId, periodKey, actorAccountId: adminAccountId, correlationId: "p0-ten-5" });
      months.push((await db.query<{ amount: string }>(`SELECT amount_paise::text AS amount FROM charges WHERE id = $1`, [chargeId])).rows[0].amount);
    }
    expect(months).toEqual(["1800000", "1950000"]);

    // Live Zoho CRM adapter credential guard
    expect(
      () => new LiveZohoCrmAdapter({ clientId: "", clientSecret: "", refreshToken: "" })
    ).toThrow("ZOHO_CREDENTIALS_MISSING");
    expect(createZohoAdapterFromEnv().mode).toBe("mock");

    // Production fail-loud guards (no silent mock/PGlite fallback when IPM_ENV=production)
    const prevEnv = {
      IPM_ENV: process.env.IPM_ENV,
      DATABASE_URL: process.env.DATABASE_URL,
      ZOHO_CLIENT_ID: process.env.ZOHO_CLIENT_ID,
      ZOHO_CLIENT_SECRET: process.env.ZOHO_CLIENT_SECRET,
      ZOHO_REFRESH_TOKEN: process.env.ZOHO_REFRESH_TOKEN,
      IPM_VAULT_DIR: process.env.IPM_VAULT_DIR,
      S3_BUCKET: process.env.S3_BUCKET,
    };
    try {
      process.env.IPM_ENV = "production";
      delete process.env.DATABASE_URL;
      delete process.env.ZOHO_CLIENT_ID;
      delete process.env.ZOHO_CLIENT_SECRET;
      delete process.env.ZOHO_REFRESH_TOKEN;
      delete process.env.IPM_VAULT_DIR;
      delete process.env.S3_BUCKET;

      await expect(createDbClient()).rejects.toThrow("DATABASE_URL_REQUIRED_IN_PRODUCTION");
      expect(() => createZohoAdapterFromEnv()).toThrow("ZOHO_CREDENTIALS_MISSING_IN_PRODUCTION");
      expect(() => createVaultAdapterFromEnv()).toThrow("VAULT_STORAGE_CONFIG_MISSING_IN_PRODUCTION");

      process.env.S3_BUCKET = "ipm-prod-vault";
      process.env.S3_ENDPOINT = "https://example.r2.cloudflarestorage.com";
      process.env.S3_ACCESS_KEY_ID = "test-key";
      process.env.S3_SECRET_ACCESS_KEY = "test-secret";
      expect(createVaultAdapterFromEnv()).toBeInstanceOf(S3StorageAdapter);
    } finally {
      Object.entries(prevEnv).forEach(([k, v]) => {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      });
    }
  });
});

describe("copying an enquiry to the CRM", () => {
  it("creates or updates its own record and never matches another person's by email or phone", async () => {
    const calls: { url: string; method?: string; body: string }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: { method?: string; body: unknown }) => {
      calls.push({ url, method: init.method, body: String(init.body) });
      return Response.json(url.includes("/oauth/") ? { access_token: "t" } : { data: [{ code: "SUCCESS", details: { id: "77" } }] });
    });
    const crm = new LiveZohoCrmAdapter({ clientId: "a", clientSecret: "b", refreshToken: "c" });
    const lead = { localLeadId: "l1", fullName: "Meena", email: null, phone: "+919800000000", intent: "rent", source: "website_renter", locality: null };
    await crm.upsertLead(lead);
    await crm.upsertLead({ ...lead, externalId: "77" });
    vi.unstubAllGlobals();

    const sent = calls.filter((c) => c.url.includes("/crm/"));
    expect(sent.map((c) => [c.method, c.url.split("/v8/")[1]])).toEqual([["POST", "Leads"], ["PUT", "Leads/77"]]);
    expect(sent.map((c) => c.body).join()).not.toContain("duplicate_check_fields");
  });
});
