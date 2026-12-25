import { addPhoto } from "./photo";
import fs from "fs";
import os from "os";
import path from "path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createDbClient, getDb, runMigrations, type DbClient } from "@/db/client";
import { acceptInvitation, createPersonAndInvitation } from "@/lib/auth";
import { exportJsonSnapshot, restoreJsonSnapshot } from "../scripts/backup-restore";

// In-memory cookie jar for testing Next.js Route Handlers with real session cookies
const cookieJar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name)! } : undefined),
    set: (name: string, value: string) => {
      cookieJar.set(name, value);
    },
    delete: (name: string) => {
      cookieJar.delete(name);
    },
  }),
}));

import { GET as getHealth } from "@/app/api/v1/health/route";
import { POST as postLogin } from "@/app/api/v1/auth/login/route";
import { POST as postLogout } from "@/app/api/v1/auth/logout/route";
import { GET as getMe } from "@/app/api/v1/auth/me/route";
import { GET as getLeads, POST as postLeads } from "@/app/api/v1/leads/route";
import { POST as postLeadAction } from "@/app/api/v1/leads/[id]/route";
import { POST as postComplexes } from "@/app/api/v1/complexes/route";
import { GET as getProperties, POST as postProperties } from "@/app/api/v1/properties/route";
import { POST as postDocuments } from "@/app/api/v1/documents/route";
import { GET as getDocumentById } from "@/app/api/v1/documents/[id]/route";
import { POST as postOwnerships } from "@/app/api/v1/properties/[id]/ownerships/route";
import { POST as postAgreements } from "@/app/api/v1/properties/[id]/agreements/route";
import { POST as postInspections } from "@/app/api/v1/inspections/route";
import { POST as postDesk } from "@/app/api/v1/admin/desk/route";
import { POST as postAdminListings } from "@/app/api/v1/admin/listings/route";
import { GET as getPublicListingsRoute } from "@/app/api/v1/listings/route";
import { GET as getPublicListingSlug } from "@/app/api/v1/listings/[slug]/route";
import { POST as postAppointments } from "@/app/api/v1/appointments/route";
import { POST as postApplications } from "@/app/api/v1/applications/route";
import { POST as postTenancies, GET as getTenancies } from "@/app/api/v1/tenancies/route";
import { POST as postVendors } from "@/app/api/v1/vendors/route";
import { GET as getRequests, POST as postRequests } from "@/app/api/v1/requests/route";
import { POST as postWorkOrders, GET as getWorkOrders } from "@/app/api/v1/work-orders/route";
import { POST as postInvoices } from "@/app/api/v1/invoices/route";
import { generateOwnerStatement } from "@/lib/service-ops";
import { GET as getStatements } from "@/app/api/v1/statements/route";
import { GET as getAdminOverview, POST as postOutboxReplay } from "@/app/api/v1/admin/overview/route";
import { POST as postAdminInvite } from "@/app/api/v1/admin/invitations/route";
import { POST as postAcceptInvite } from "@/app/api/v1/auth/accept-invite/route";

function jsonReq(url: string, method: string, body?: unknown) {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

/** A weekday two to four days ahead, so the visit rules hold whenever this runs. */
function visitAt(time: string): string {
  const day = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  while ([0, 6].includes(day.getUTCDay())) day.setUTCDate(day.getUTCDate() + 1);
  return `${day.toISOString().slice(0, 10)}T${time}:00Z`;
}

describe("HTTP API End-to-End Cross-Role Acceptance Scenario", () => {
  let db: DbClient;

  beforeAll(async () => {
    // A throwaway database: rate limits and records must not carry over between runs.
    process.env.DATABASE_URL = "";
    Object.assign(globalThis, { ipmDb: createDbClient({ dataDir: "memory://" }) });
    db = await getDb();
    await runMigrations(db);

    const existing = await db.query(`SELECT id FROM accounts WHERE email = 'http-admin@ipm.local'`);
    if (existing.rows.length === 0) {
      const inv = await createPersonAndInvitation(db, {
        fullName: "HTTP Admin",
        email: "http-admin@ipm.local",
        role: "admin",
        scopeType: "global",
        correlationId: "http-seed-1",
      });
      await acceptInvitation(db, {
        rawToken: inv.rawToken,
        password: "HttpAdminPassword!123",
        correlationId: "http-seed-2",
      });
    }
  });

  afterAll(async () => {
    cookieJar.clear();
  });

  it("executes the complete 9-step cross-role journey over HTTP routes + negative auth + full backup/restore", async () => {
    // Unauthenticated direct propertyId appointment blocked (401)
    cookieJar.clear();
    expect(
      (
        await postAppointments(
          jsonReq("http://localhost/api/v1/appointments", "POST", {
            propertyId: crypto.randomUUID(),
            startAt: visitAt("10:00"),
            endAt: visitAt("11:00"),
            consentGiven: true,
          })
        )
      ).status
    ).toBe(401);

    // Health check
    const healthRes = await getHealth(jsonReq("http://localhost/api/v1/health", "GET"));
    expect(healthRes.status).toBe(200);

    // Unauthenticated caller denied on private routes
    cookieJar.clear();
    expect((await getMe(jsonReq("http://localhost/api/v1/auth/me", "GET"))).status).toBe(401);
    expect((await getLeads(jsonReq("http://localhost/api/v1/leads", "GET"))).status).toBe(401);

    // Step 1: Owner submits enquiry on public website
    const leadRes = await postLeads(
      jsonReq("http://localhost/api/v1/leads", "POST", {
        idempotencyKey: `http-e2e-${Date.now()}`,
        source: "website_owner",
        intent: "rent_out",
        fullName: "Kalyani Sen",
        email: `kalyani.${Date.now()}@example.com`,
        locality: "Joka",
        propertySummary: "2 BHK Semi-Furnished",
        consentGiven: true,
      })
    );
    expect(leadRes.status).toBe(201);
    expect(await leadRes.json()).toEqual({ received: true, correlationId: expect.any(String) });
    const { id: leadId } = (await db.query<{ id: string }>(`SELECT id FROM leads ORDER BY created_at DESC LIMIT 1`)).rows[0];

    // Admin signs in
    const loginRes = await postLogin(
      jsonReq("http://localhost/api/v1/auth/login", "POST", {
        email: "http-admin@ipm.local",
        password: "HttpAdminPassword!123",
      })
    );
    expect(loginRes.status).toBe(200);

    // Replay outbox -> syncs lead to Mock Zoho CRM
    const outboxRes = await postOutboxReplay(jsonReq("http://localhost/api/v1/admin/overview", "POST", {}));
    expect(outboxRes.status).toBe(200);

    // Step 2: Admin converts lead, creates complex + property, uploads signed PMA, verifies ownership & activates agreement
    const convRes = await postLeadAction(
      jsonReq(`http://localhost/api/v1/leads/${leadId}`, "POST", { action: "convert" }),
      { params: Promise.resolve({ id: leadId }) }
    );
    expect(convRes.status).toBe(200);
    const { personId: ownerPersonId } = await convRes.json();

    const compRes = await postComplexes(
      jsonReq("http://localhost/api/v1/complexes", "POST", {
        name: `Eden Court ${Date.now()}`,
        locality: "Joka",
        addressLine: "Joka Main Road, Kolkata",
      })
    );
    expect(compRes.status).toBe(201);
    const { complexId } = await compRes.json();

    const propRes = await postProperties(
      jsonReq("http://localhost/api/v1/properties", "POST", {
        complexId,
        blockTower: "A",
        privateUnitRef: `A-${Math.floor(Math.random() * 900 + 100)}`,
        bhk: 2,
        furnishing: "semi_furnished",
      })
    );
    expect(propRes.status).toBe(201);
    const { propertyId } = await propRes.json();

    const docRes = await postDocuments(
      jsonReq("http://localhost/api/v1/documents", "POST", {
        classification: "agreement",
        ownerEntityType: "property",
        ownerEntityId: propertyId,
        originalFilename: "signed-pma.pdf",
        mimeType: "application/pdf",
        contentBase64: Buffer.from("%PDF Signed PMA HTTP").toString("base64"),
      })
    );
    expect(docRes.status).toBe(201);
    const { documentId: pmaDocId } = await docRes.json();

    const ownRes = await postOwnerships(
      jsonReq(`http://localhost/api/v1/properties/${propertyId}/ownerships`, "POST", {
        action: "add",
        personId: ownerPersonId,
        relationshipType: "owner",
      }),
      { params: Promise.resolve({ id: propertyId }) }
    );
    const { ownershipId } = await ownRes.json();

    await postOwnerships(
      jsonReq(`http://localhost/api/v1/properties/${propertyId}/ownerships`, "POST", {
        action: "verify",
        ownershipId,
        decision: "verified",
      }),
      { params: Promise.resolve({ id: propertyId }) }
    );

    const agRes = await postAgreements(
      jsonReq(`http://localhost/api/v1/properties/${propertyId}/agreements`, "POST", {
        action: "create",
        ownerPersonId,
        serviceScope: "full_management",
        feeType: "percentage",
        feeValue: 10,
        signedDocumentId: pmaDocId,
      }),
      { params: Promise.resolve({ id: propertyId }) }
    );
    const { agreementId } = await agRes.json();

    const actAgRes = await postAgreements(
      jsonReq(`http://localhost/api/v1/properties/${propertyId}/agreements`, "POST", {
        action: "activate",
        agreementId,
      }),
      { params: Promise.resolve({ id: propertyId }) }
    );
    expect(actAgRes.status).toBe(200);

    // Readiness inspection passes
    const inspRes = await postInspections(
      jsonReq("http://localhost/api/v1/inspections", "POST", {
        action: "create",
        propertyId,
        inspectionType: "readiness",
        items: [{ roomOrAsset: "Living Room", conditionRating: "good" }],
        completeImmediately: true,
      })
    );
    expect(inspRes.status).toBe(201);
    const { inspectionId, readinessStatus } = await inspRes.json();
    expect(readinessStatus).toBe("ready");

    // Step 3: Publish redacted listing & verify public API
    const slug = `eden-court-2bhk-${Date.now()}`;
    const listCreate = await postAdminListings(
      jsonReq("http://localhost/api/v1/admin/listings", "POST", {
        action: "create",
        propertyId,
        publicSlug: slug,
        headline: "Bright 2 BHK in Joka",
        description: "Modern apartment close to Joka Metro.",
        monthlyRentPaise: 1800000,
        securityDepositPaise: 3600000,
        availableFrom: "2027-01-15",
      })
    );
    const { listingId } = await listCreate.json();
    const desk = (body: object) => postDesk(jsonReq("http://localhost/api/v1/admin/desk", "POST", body));
    const ownerSaysYes = async (target: string, id: string) => {
      expect((await desk({ action: "send_to_owner", target, id, summary: "Papers checked." })).status).toBe(200);
      expect((await desk({ action: "owner_answer", target, id, decision: "approved", note: "By phone, test" })).status).toBe(200);
    };
    await ownerSaysYes("listing", listingId);
    await addPhoto(db, listingId);

    await postAdminListings(
      jsonReq("http://localhost/api/v1/admin/listings", "POST", {
        action: "publish",
        listingId,
      })
    );

    const pubList = await getPublicListingsRoute(jsonReq("http://localhost/api/v1/listings", "GET"));
    expect(pubList.status).toBe(200);
    const pubDetail = await getPublicListingSlug(
      jsonReq(`http://localhost/api/v1/listings/${slug}`, "GET"),
      { params: Promise.resolve({ slug }) }
    );
    expect(pubDetail.status).toBe(200);

    // Step 4: Tenant books viewing, applies, admin accepts & activates tenancy
    const unticked = await postAppointments(
      jsonReq("http://localhost/api/v1/appointments", "POST", { listingId, fullName: "No Tick", email: "no.tick@example.com", startAt: visitAt("10:30") })
    );
    expect(unticked.status).toBe(422);

    const appt1 = await postAppointments(
      jsonReq("http://localhost/api/v1/appointments", "POST", {
        listingId,
        fullName: "Arjun Bose",
        email: `arjun.${Date.now()}@example.com`,
        startAt: visitAt("10:30"),
        endAt: visitAt("11:00"),
        consentGiven: true,
      })
    );
    expect(appt1.status).toBe(201);

    // Overlapping slot returns 409
    const apptConflict = await postAppointments(
      jsonReq("http://localhost/api/v1/appointments", "POST", {
        listingId,
        fullName: "Other Visitor",
        email: "other@example.com",
        startAt: visitAt("10:30"),
        endAt: visitAt("11:30"),
        consentGiven: true,
      })
    );
    expect(apptConflict.status).toBe(409);

    const tenantEmail = `arjun.tenant.${Date.now()}@example.com`;
    const appRes = await postApplications(
      jsonReq("http://localhost/api/v1/applications", "POST", {
        listingId,
        fullName: "Arjun Bose",
        email: tenantEmail,
        proposedRentPaise: 1800000,
        proposedMoveIn: "2027-01-15",
        consentGiven: true,
      })
    );
    expect(appRes.status).toBe(201);
    const { applicationId, applicantPersonId } = await appRes.json();
    await ownerSaysYes("application", applicationId);

    const decRes = await postApplications(
      jsonReq("http://localhost/api/v1/applications", "POST", {
        action: "decide",
        applicationId,
        decision: "accept",
      })
    );
    expect(decRes.status).toBe(200);

    // A paper with a Bengali name, which used to break the download
    const rentPaper = await postDocuments(
      jsonReq("http://localhost/api/v1/documents", "POST", {
        classification: "agreement",
        ownerEntityType: "property",
        ownerEntityId: propertyId,
        originalFilename: "ভাড়া চুক্তি.pdf",
        mimeType: "application/pdf",
        contentBase64: Buffer.from("%PDF Signed rent agreement").toString("base64"),
      })
    );
    const { documentId: rentDocId } = await rentPaper.json();

    const tenRes = await postTenancies(
      jsonReq("http://localhost/api/v1/tenancies", "POST", {
        action: "activate",
        propertyId,
        applicationId,
        primaryTenantPersonId: applicantPersonId,
        agreementDocumentId: rentDocId,
        moveInInspectionId: inspectionId,
        startDate: "2027-01-15",
        endDate: "2027-12-14",
        monthlyRentPaise: 1800000,
        securityDepositPaise: 3600000,
      })
    );
    expect(tenRes.status).toBe(201);
    const { tenancyId } = await tenRes.json();

    // Generate & pay rent charge
    const chgRes = await postTenancies(
      jsonReq("http://localhost/api/v1/tenancies", "POST", {
        action: "charge",
        tenancyId,
        periodKey: "2027-01",
      })
    );
    const { chargeId } = await chgRes.json();
    const firstRent = Math.round((1800000 * 17) / 31); // 15 to 31 January

    await postTenancies(
      jsonReq("http://localhost/api/v1/tenancies", "POST", {
        action: "pay",
        tenancyId,
        propertyId,
        chargeId,
        providerTxnRef: `HTTP-UTR-${Date.now()}`,
        amountPaise: firstRent,
      })
    );

    // Step 5: Invite tenant, tenant logs in & registers maintenance complaint, denied admin endpoints
    const invRes = await postAdminInvite(
      jsonReq("http://localhost/api/v1/admin/invitations", "POST", {
        fullName: "Arjun Bose",
        email: tenantEmail,
        role: "tenant",
        scopeType: "tenancy",
        scopeId: tenancyId,
      })
    );
    const { rawToken: tenantToken } = await invRes.json();

    await postLogout(jsonReq("http://localhost/api/v1/auth/logout", "POST"));
    const acceptRes = await postAcceptInvite(
      jsonReq("http://localhost/api/v1/auth/accept-invite", "POST", {
        token: tenantToken,
        password: "TenantHttpPass!123",
      })
    );
    const { accountId: tenantAccountId } = await acceptRes.json();
    await postLogin(
      jsonReq("http://localhost/api/v1/auth/login", "POST", {
        email: tenantEmail,
        password: "TenantHttpPass!123",
      })
    );

    // Tenant cannot access admin overview or other admin routes (403)
    expect((await getAdminOverview(jsonReq("http://localhost/api/v1/admin/overview", "GET"))).status).toBe(403);
    // The tenant opens their own rent agreement, never the owner's agreement with Ibhan
    const own = await getDocumentById(jsonReq(`http://localhost/api/v1/documents/${rentDocId}`, "GET"), { params: Promise.resolve({ id: rentDocId }) });
    expect(own.status).toBe(200);
    expect(own.headers.get("Content-Disposition")).toContain(`filename*=UTF-8''${encodeURIComponent("ভাড়া চুক্তি.pdf")}`);
    expect(
      (
        await getDocumentById(jsonReq(`http://localhost/api/v1/documents/${pmaDocId}`, "GET"), {
          params: Promise.resolve({ id: pmaDocId }),
        })
      ).status
    ).toBe(403);
    expect((await getTenancies(jsonReq("http://localhost/api/v1/tenancies", "GET"))).status).toBe(200);

    // Tenant blocked from uploading public_approved media or attaching doc to unowned property (403)
    expect(
      (
        await postDocuments(
          jsonReq("http://localhost/api/v1/documents", "POST", {
            classification: "public_listing_media",
            ownerEntityType: "property",
            ownerEntityId: propertyId,
            originalFilename: "hack.png",
            mimeType: "image/png",
            contentBase64: Buffer.from("\x89PNG fake", "latin1").toString("base64"),
            accessPolicy: "public_approved",
          })
        )
      ).status
    ).toBe(403);
    expect(
      (
        await postDocuments(
          jsonReq("http://localhost/api/v1/documents", "POST", {
            classification: "general",
            ownerEntityType: "property",
            ownerEntityId: propertyId,
            originalFilename: "note.txt",
            mimeType: "text/plain",
            contentBase64: Buffer.from("note").toString("base64"),
          })
        )
      ).status
    ).toBe(403);
    // Tenant blocked from creating service request on unrelated property (403)
    expect(
      (
        await postRequests(
          jsonReq("http://localhost/api/v1/requests", "POST", {
            propertyId: crypto.randomUUID(),
            category: "plumbing",
            description: "Hostile cross-property request",
          })
        )
      ).status
    ).toBe(403);

    const srRes = await postRequests(
      jsonReq("http://localhost/api/v1/requests", "POST", {
        propertyId,
        tenancyId,
        category: "plumbing",
        priority: "urgent",
        description: "Kitchen tap leaking continuously",
      })
    );
    expect(srRes.status).toBe(201);
    const { requestId } = await srRes.json();

    // The owner lists this flat's tenancy, rent and repairs only while their access is open
    const { email: ownerEmail } = (await db.query<{ email: string }>(`SELECT email FROM persons WHERE id = $1`, [ownerPersonId])).rows[0];
    const ownerInvite = await createPersonAndInvitation(db, { fullName: "Kalyani Sen", email: ownerEmail, role: "owner", scopeType: "property", scopeId: propertyId, correlationId: "http-owner" });
    const ownerLogin = await acceptInvitation(db, { rawToken: ownerInvite.rawToken, password: "OwnerHttpPass!123", correlationId: "http-owner" });
    await postLogin(jsonReq("http://localhost/api/v1/auth/login", "POST", { email: ownerEmail, password: "OwnerHttpPass!123" }));
    const ownerLists = async () => {
      const { tenancies, charges } = await (await getTenancies(jsonReq("http://localhost/api/v1/tenancies", "GET"))).json();
      const { requests } = await (await getRequests(jsonReq("http://localhost/api/v1/requests", "GET"))).json();
      const { properties } = await (await getProperties(jsonReq("http://localhost/api/v1/properties", "GET"))).json();
      return [tenancies, charges, requests, properties].map((list) => list.length);
    };
    expect(await ownerLists()).toEqual([1, 1, 1, 1]);
    await db.query(`UPDATE role_grants SET revoked_at = NOW() WHERE account_id = $1`, [ownerLogin.accountId]);
    expect(await ownerLists()).toEqual([0, 0, 0, 0]);

    // Step 6 & 7: Admin logs back in, approves vendor, assigns work order, approves quote, passes QA, closes request
    await postLogin(
      jsonReq("http://localhost/api/v1/auth/login", "POST", {
        email: "http-admin@ipm.local",
        password: "HttpAdminPassword!123",
      })
    );

    const venRes = await postVendors(
      jsonReq("http://localhost/api/v1/vendors", "POST", {
        legalName: "Joka Express Plumbing",
        displayName: "Joka Plumbing",
        serviceCategories: ["plumbing"],
        coverageLocalities: ["Joka"],
      })
    );
    const { vendorId } = await venRes.json();

    const woRes = await desk({ action: "price_repair", requestId, vendorId, amountPaise: 120000, scopeText: "Cartridge + labour" });
    expect(woRes.status).toBe(200);
    const { workOrderId } = await woRes.json();
    expect((await getWorkOrders(jsonReq("http://localhost/api/v1/work-orders", "GET"))).status).toBe(200);

    // Staff cannot approve a price themselves. The owner's answer is written down with how it was given.
    const shortcut = { action: "quote", workOrderId, vendorId, revision: 1, amountPaise: 120000, scopeText: "Cartridge", decision: "approved" };
    expect((await postWorkOrders(jsonReq("http://localhost/api/v1/work-orders", "POST", shortcut))).status).toBe(422);
    const quote = await db.query<{ id: string }>(`SELECT id FROM quotes WHERE work_order_id = $1 AND status = 'submitted'`, [workOrderId]);
    expect((await desk({ action: "owner_answer", target: "quote", id: quote.rows[0].id, decision: "approved", note: "By phone, test" })).status).toBe(200);

    const qaRes = await postWorkOrders(
      jsonReq("http://localhost/api/v1/work-orders", "POST", {
        action: "qa",
        workOrderId,
        submittedByAccountId: tenantAccountId,
        qaOutcome: "passed",
        notes: "No leak observed",
      })
    );
    expect(qaRes.status).toBe(201);

    const invApproveRes = await postInvoices(
      jsonReq("http://localhost/api/v1/invoices", "POST", {
        vendorId,
        workOrderId,
        invoiceNumber: `INV-${Date.now()}`,
        amountPaise: 120000,
      })
    );
    expect(invApproveRes.status).toBe(201);

    const closeRes = await postRequests(
      jsonReq("http://localhost/api/v1/requests", "POST", {
        action: "close",
        requestId,
        resolutionNotes: "Verified fixed",
      })
    );
    expect(closeRes.status).toBe(200);

    // Step 8: Owner statement & KPIs updated
    const staffId = (await db.query<{ account_id: string }>(`SELECT account_id FROM role_grants WHERE role = 'admin' LIMIT 1`)).rows[0].account_id;
    const stmtData = await generateOwnerStatement(db, { propertyId, ownerPersonId, periodKey: "2027-01", managementFeePercent: 10, actorAccountId: staffId, correlationId: "http-stmt" });
    // 18,000 INR - 1,200 INR expense - 1,800 INR (10% fee) = 15,000 INR (1,500,000 paise)
    expect(stmtData.netPayablePaise).toBe(firstRent - 120000 - Math.round(firstRent / 10));
    expect((await getStatements(jsonReq("http://localhost/api/v1/statements", "GET"))).status).toBe(200);

    const ovRes = await getAdminOverview(jsonReq("http://localhost/api/v1/admin/overview", "GET"));
    expect(ovRes.status).toBe(200);

    // Full DB + .vault/ backup & restore verification (F53 / T25)
    const vaultRoot = path.join(process.cwd(), ".vault");
    const snap = await exportJsonSnapshot(db, undefined, vaultRoot);
    expect(snap.tables.tenancies.length).toBeGreaterThanOrEqual(1);
    expect(snap.tables.owner_statements.length).toBeGreaterThanOrEqual(1);
    expect((snap.vaultFiles ?? []).length).toBeGreaterThanOrEqual(1);

    const isolatedDb = await createDbClient({ dataDir: "memory://" });
    const isolatedVault = fs.mkdtempSync(path.join(os.tmpdir(), "ipm-full-restore-"));
    try {
      await runMigrations(isolatedDb);
      const restored = await restoreJsonSnapshot(isolatedDb, snap, isolatedVault);
      expect(restored.tableCounts.owner_statements).toBeGreaterThanOrEqual(1);
      expect(restored.restoredVaultFiles).toBeGreaterThanOrEqual(1);
    } finally {
      await isolatedDb.close();
      fs.rmSync(isolatedVault, { recursive: true, force: true });
    }
  });
});
