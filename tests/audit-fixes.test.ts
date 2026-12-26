import { keptName } from "@/lib/vault";
import { safeToSend } from "@/lib/mail";
/** Second-pass verification. Each test asserts CORRECT behaviour, so a failure is a finding. */
import fs from "fs";
import os from "os";
import path from "path";
import { beforeEach, describe, expect, it } from "vitest";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createDbClient, runMigrations, type DbClient } from "@/db/client";
import { acceptInvitation, createPersonAndInvitation } from "@/lib/auth";
import { addOwnershipRecord, createComplex, createPropertyDraft } from "@/lib/properties";
import {
  answerJob, approveVendorInvoice, closeServiceRequest, createServiceRequest, offboardVendor, registerAndApproveVendor, reopenAsTenant,
  submitCompletionAndQa, triageServiceRequest,
} from "@/lib/service-ops";
import { finishRepair, moveTenantOut, priceRepair, recordDeposit, recordDepositReturn, recordRent } from "@/lib/desk-ops";
import { recordTenantBill } from "@/lib/tenant-bills";
import { decideAsOwner } from "@/lib/owner-decisions";
import { canUseFiles } from "@/lib/attachments";
import { goesByItself } from "@/lib/mail";
import { queueTurnNotices } from "@/lib/notices";
import { runRounds } from "@/lib/rounds";
import { settleMessage, waitingMessages } from "@/lib/messages";
import { deskGuides, publicGuides, saveGuide } from "@/lib/guides";
import { GUIDES } from "@/content/guides";
import { LocalVaultAdapter, retrieveAuthorizedDocument, uploadPrivateDocument } from "@/lib/vault";

let db: DbClient;
let admin: string;
let propertyId: string;
let tenancyId: string;
let owner: { accountId: string; personId: string };
let tenant: { accountId: string; personId: string };
let n = 0;
const cid = () => `verify-${++n}`;
const staff = () => ({ accountId: admin, correlationId: cid() });
const rows = async <T = any>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows; // eslint-disable-line @typescript-eslint/no-explicit-any
const count = async (from: string, p: unknown[] = []) => Number((await rows(`SELECT COUNT(*)::int AS n FROM ${from}`, p))[0].n);

async function user(email: string, role: "admin" | "owner" | "tenant" | "vendor_manager", scopeType: "global" | "property" | "tenancy" | "organisation", scopeId?: string) {
  const inv = await createPersonAndInvitation(db, { fullName: email.split("@")[0], email, role, scopeType, scopeId, correlationId: cid() });
  const { accountId } = await acceptInvitation(db, { rawToken: inv.rawToken, password: "AuditPassword!123", correlationId: cid() });
  return { accountId, personId: (await rows(`SELECT person_id FROM accounts WHERE id = $1`, [accountId]))[0].person_id as string };
}

beforeEach(async () => {
  db = await createDbClient({ dataDir: "memory://" });
  await runMigrations(db);
  Object.assign(globalThis, { ipmDb: Promise.resolve(db) });
  admin = (await user("admin@v.test", "admin", "global")).accountId;
  const { complexId } = await createComplex(db, { name: "Verify Towers", locality: "Joka", addressLine: "Joka Road", actorAccountId: admin, correlationId: cid() });
  propertyId = (await createPropertyDraft(db, { complexId, privateUnitRef: "A-1", bhk: 2, actorAccountId: admin, correlationId: cid() })).propertyId;
  owner = await user("owner@v.test", "owner", "property", propertyId);
  await db.query(`INSERT INTO ownerships (property_id, person_id, relationship_type, verification_status) VALUES ($1, $2, 'owner', 'verified')`, [propertyId, owner.personId]);
  await db.query(`INSERT INTO management_agreements (property_id, owner_person_id, service_scope, fee_type, fee_value, status, effective_from) VALUES ($1, $2, 'full_management', 'percentage', 8, 'active', '2026-01-01')`, [propertyId, owner.personId]);
  tenancyId = (await rows(`INSERT INTO tenancies (property_id, start_date, end_date, monthly_rent_paise, security_deposit_paise, status) VALUES ($1, '2026-06-01', '2027-11-30', 2000000, 4000000, 'active') RETURNING id`, [propertyId]))[0].id;
  tenant = await user("tenant@v.test", "tenant", "tenancy", tenancyId);
  await db.query(`INSERT INTO tenancy_parties (tenancy_id, person_id, party_role) VALUES ($1, $2, 'primary_tenant')`, [tenancyId, tenant.personId]);
});

const report = async (description = "Kitchen tap leaks all night", priority: "standard" | "emergency" = "standard") =>
  (await createServiceRequest(db, { propertyId, tenancyId, requesterAccountId: tenant.accountId, category: "plumbing", description, priority, correlationId: cid() })).requestId;
async function vendor(name: string) {
  const v = await registerAndApproveVendor(db, { legalName: name, displayName: name, serviceCategories: ["plumbing"], coverageLocalities: ["Joka"], adminAccountId: admin, correlationId: cid() });
  return { ...v, manager: await user(`${name}@v.test`, "vendor_manager", "organisation", v.organisationId) };
}
const price = (requestId: string, vendorId: string) => priceRepair(db, staff(), { requestId, vendorId, amountPaise: 100000, scopeText: "Replace washer" });
const approve = async (wo: string) => decideAsOwner(db, { ...owner, correlationId: cid() }, { target: "quote", id: (await rows(`SELECT id FROM quotes WHERE work_order_id = $1 AND status = 'submitted'`, [wo]))[0].id, decision: "approved" });
const finish = (wo: string, bill: string) => finishRepair(db, staff(), { workOrderId: wo, invoiceNumber: bill, amountPaise: 100000, notes: "Checked" });
const answer = (who: { accountId: string }, input: Parameters<typeof answerJob>[2]) => answerJob(db, { accountId: who.accountId, correlationId: cid() }, input);
const soon = (d = 2) => new Date(Date.now() + d * 86400000).toISOString();
const qa = (wo: string, qaOutcome: "passed" | "rework_required") => submitCompletionAndQa(db, { workOrderId: wo, submittedByAccountId: null, qaReviewerAccountId: admin, qaOutcome, correlationId: cid() });
const waiting = async (email: string) => (await waitingMessages(db)).filter((m) => m.email === email);
const sendAll = async () => { for (const m of await waitingMessages(db)) await settleMessage(db, staff(), { messageId: m.id, result: "delivered" }); };

describe("migration 0014 on an existing database", () => {
  async function dirty(seed: (old: DbClient, vendorId: string, wo: string[]) => Promise<void>) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ipm-mig-"));
    for (const f of fs.readdirSync("db/migrations")) if (f < "0014") fs.copyFileSync(path.join("db/migrations", f), path.join(dir, f));
    const main = db;
    const old = await createDbClient({ dataDir: "memory://" });
    await runMigrations(old, dir);
    db = old;
    admin = (await user("admin@m.test", "admin", "global")).accountId;
    const { complexId } = await createComplex(db, { name: "Old", locality: "Joka", addressLine: "Joka Road", actorAccountId: admin, correlationId: cid() });
    const p = (await createPropertyDraft(db, { complexId, privateUnitRef: "1", bhk: 2, actorAccountId: admin, correlationId: cid() })).propertyId;
    const v = await registerAndApproveVendor(db, { legalName: "Old Co", displayName: "Old Co", serviceCategories: ["plumbing"], coverageLocalities: ["Joka"], adminAccountId: admin, correlationId: cid() });
    const wos: string[] = [];
    for (let i = 0; i < 2; i++) {
      const r = (await createServiceRequest(db, { propertyId: p, requesterAccountId: admin, category: "plumbing", description: `job ${i}`, correlationId: cid() })).requestId;
      wos.push((await rows(`INSERT INTO work_orders (request_id, property_id, vendor_id, trade, scope_summary, status) VALUES ($1,$2,$3,'plumbing','fix','completed') RETURNING id`, [r, p, v.vendorId]))[0].id);
    }
    await seed(old, v.vendorId, wos);
    db = main;
    return old;
  }
  const bill = (old: DbClient, v: string, wo: string, no: string) => old.query(`INSERT INTO vendor_invoices (vendor_id, work_order_id, invoice_number, amount_paise, status) VALUES ($1,$2,$3,100,'approved')`, [v, wo, no]);

  it("V01 upgrades when one job already has two bills (the old code allowed this)", async () => {
    const old = await dirty(async (o, v, wo) => { await bill(o, v, wo[0], "A-1"); await bill(o, v, wo[0], "A-1a"); });
    await expect(runMigrations(old)).resolves.toBeDefined();
  });
  it("V02 upgrades when bill numbers differ only by case", async () => {
    const old = await dirty(async (o, v, wo) => { await bill(o, v, wo[0], "b-1"); await bill(o, v, wo[1], "B-1"); });
    await expect(runMigrations(old)).resolves.toBeDefined();
  });
});

describe("repairs", () => {
  it("V03 the same words again after the first repair closed, or from the next tenant, is a new repair", async () => {
    const a = await report();
    await closeServiceRequest(db, { requestId: a, resolutionNotes: "done", actorAccountId: admin, correlationId: cid() });
    const b = await report();
    expect(b).not.toBe(a);
    await db.query(`UPDATE tenancies SET status = 'ended' WHERE id = $1`, [tenancyId]);
    const t2 = (await rows(`INSERT INTO tenancies (property_id, start_date, end_date, monthly_rent_paise, security_deposit_paise, status) VALUES ($1,'2026-12-01','2027-11-30',1,0,'active') RETURNING id`, [propertyId]))[0].id;
    const c = (await createServiceRequest(db, { propertyId, tenancyId: t2, requesterAccountId: admin, category: "plumbing", description: "Kitchen tap leaks all night", correlationId: cid() })).requestId;
    expect(c).not.toBe(b);
  });
  it("V04 the same words sent again as an emergency is not swallowed at standard priority", async () => {
    await report("Water everywhere", "standard");
    const again = await report("Water everywhere", "emergency");
    expect((await rows(`SELECT priority FROM service_requests WHERE id = $1`, [again]))[0].priority).toBe("emergency");
  });
  it("V05 price sent twice with a NEW repairer name makes one firm and one job", async () => {
    const r = await report();
    for (let i = 0; i < 2; i++) await priceRepair(db, staff(), { requestId: r, newVendor: "Ram Plumbing", amountPaise: 100000, scopeText: "Washer" });
    expect([await count("vendors"), await count("work_orders WHERE request_id = $1", [r])]).toEqual([1, 1]);
  });
  it("V06 decline, same repairer reprices, rework, offboard with and without a replacement all still finish", async () => {
    const r = await report();
    const a = await vendor("alpha");
    const { workOrderId } = await price(r, a.vendorId);
    await approve(workOrderId);
    await answer(a.manager, { workOrderId, declineReason: "busy" });
    expect((await price(r, a.vendorId)).workOrderId).toBe(workOrderId);
    await approve(workOrderId);
    await answer(a.manager, { workOrderId, done: true });
    await qa(workOrderId, "rework_required");
    await answer(a.manager, { workOrderId, startAt: soon() });
    const b = await vendor("beta");
    await offboardVendor(db, { vendorId: a.vendorId, reassignToVendorId: b.vendorId, reason: "gone", actorAccountId: admin, correlationId: cid() });
    await expect(answer(b.manager, { workOrderId, startAt: soon() })).rejects.toThrow();
    await price(r, b.vendorId);
    await approve(workOrderId);
    await offboardVendor(db, { vendorId: b.vendorId, reason: "gone", actorAccountId: admin, correlationId: cid() });
    const c = await vendor("gamma");
    const next = (await price(r, c.vendorId)).workOrderId;
    await approve(next);
    await finish(next, "C-1");
    expect((await rows(`SELECT status FROM service_requests WHERE id = $1`, [r]))[0].status).toBe("closed");
  });
  it("V07 a repairer can still open the bill they sent in", async () => {
    const r = await report();
    const a = await vendor("alpha");
    const { workOrderId } = await price(r, a.vendorId);
    await approve(workOrderId);
    const vault = new LocalVaultAdapter(fs.mkdtempSync(path.join(os.tmpdir(), "ipm-v-")));
    const up = await uploadPrivateDocument(db, vault, { classification: "invoice", ownerEntityType: "work_order", ownerEntityId: workOrderId, originalFilename: "b.pdf", mimeType: "application/pdf", bytes: Buffer.from("%PDF x"), uploadedByAccountId: a.manager.accountId, correlationId: cid() });
    await expect(retrieveAuthorizedDocument(db, vault, { documentId: up.documentId, requestingAccountId: a.manager.accountId, correlationId: cid() })).resolves.toBeDefined();
  });
});

describe("messages", () => {
  it("V08 repeated runs add nothing, and sent or skipped messages stay so", async () => {
    await price(await report(), (await vendor("alpha")).vendorId);
    await runRounds(db);
    const first = await count("communications");
    await sendAll();
    for (let i = 0; i < 4; i++) await runRounds(db);
    expect([await count("communications"), (await waitingMessages(db)).length]).toEqual([first, 0]);
  });
  it("V09 work sent back a second time tells the repairer again", async () => {
    const r = await report();
    const a = await vendor("alpha");
    const { workOrderId } = await price(r, a.vendorId);
    await approve(workOrderId);
    for (let round = 0; round < 2; round++) {
      await answer(a.manager, { workOrderId, done: true });
      await qa(workOrderId, "rework_required");
      await queueTurnNotices(db);
      expect((await waiting("alpha@v.test")).filter((m) => /another visit/.test(m.body)), `round ${round + 1}`).toHaveLength(1);
      await sendAll();
    }
  });
  it("V11 re-saving who pays on a closed repair does not announce 'finished' again", async () => {
    const r = await report();
    await closeServiceRequest(db, { requestId: r, resolutionNotes: "done", actorAccountId: admin, correlationId: cid() });
    await queueTurnNotices(db);
    await sendAll();
    await triageServiceRequest(db, { requestId: r, priority: "standard", liability: "owner", liabilityReason: "wear", actorAccountId: admin, correlationId: cid() });
    await queueTurnNotices(db);
    expect((await waiting("tenant@v.test")).filter((m) => /finished/.test(m.body))).toHaveLength(0);
  });
  it("V13 a visit-time moved away and back is listed once", async () => {
    const r = await report();
    const a = await vendor("alpha");
    const { workOrderId } = await price(r, a.vendorId);
    await approve(workOrderId);
    const t1 = soon(2);
    for (const startAt of [t1, soon(3), t1]) { await answer(a.manager, { workOrderId, startAt }); await queueTurnNotices(db); }
    expect((await waiting("tenant@v.test")).filter((m) => /coming on/.test(m.body))).toHaveLength(1);
  });
});

describe("money", () => {
  const month = (k: number) => new Date(Date.UTC(2026, 11 + k, 1)).toISOString().slice(0, 7);
  it("V14 two months in one transfer works when the later month is chosen; a wrong-flat date rule allows 90 days early", async () => {
    await runRounds(db);
    for (const c of await rows(`SELECT period_key FROM charges WHERE period_key < '2026-12' ORDER BY 1`)) await recordRent(db, staff(), { tenancyId, periodKey: c.period_key, amountPaise: 2000000, reference: `R-${c.period_key}` });
    await expect(recordRent(db, staff(), { tenancyId, periodKey: month(1), amountPaise: 4000000, reference: "TWO" })).resolves.toBeDefined();
    await expect(recordRent(db, staff(), { tenancyId, periodKey: month(2), amountPaise: 2000000, reference: "EARLY", receivedOn: "2026-03-10" })).resolves.toBeDefined();
    await expect(recordRent(db, staff(), { tenancyId, periodKey: month(3), amountPaise: 2000000, reference: "TOO-EARLY", receivedOn: "2026-01-10" })).rejects.toThrow("DATE_BEFORE_TENANCY");
  });
  it("V15 the same bill entered twice at once through the bill step is recorded once", async () => {
    const r = await report();
    const a = await vendor("alpha");
    const { workOrderId } = await price(r, a.vendorId);
    await approve(workOrderId);
    await qa(workOrderId, "passed");
    await Promise.allSettled(["X-1", "X-2"].map((invoiceNumber) => approveVendorInvoice(db, { vendorId: a.vendorId, workOrderId, invoiceNumber, amountPaise: 100000, actorAccountId: admin, correlationId: cid() })));
    expect(await count("vendor_invoices")).toBe(1);
  });
});

describe("owners and guides", () => {
  it("V16 adding an owner again with their proof keeps the proof", async () => {
    await addOwnershipRecord(db, { propertyId, personId: owner.personId, relationshipType: "owner", authorityScope: "limited", actorAccountId: admin, correlationId: cid() });
    const doc = (await rows(`INSERT INTO documents (classification, owner_entity_type, owner_entity_id, storage_key, original_filename, mime_type, size_bytes, sha256_hash, access_policy) VALUES ('verification_evidence','property',$1,'k','p.pdf','application/pdf',1,'x','private') RETURNING id`, [propertyId]))[0].id;
    await addOwnershipRecord(db, { propertyId, personId: owner.personId, relationshipType: "owner", evidenceDocumentId: doc, actorAccountId: admin, correlationId: cid() });
    expect(await count("ownerships WHERE property_id = $1 AND evidence_document_id = $2", [propertyId, doc])).toBe(1);
  });
  it("V17 built-in and new guides: edit, hide, show keep one row and the first date; same new title twice saves one", async () => {
    const me = staff();
    const g = (await deskGuides(db)).find((x) => x.slug === GUIDES[0].slug)!;
    await saveGuide(db, me, { ...g, title: "Edited title here" });
    await saveGuide(db, me, { ...g, published: false });
    await saveGuide(db, me, g);
    expect((await publicGuides(db)).find((x) => x.slug === g.slug)!.publishedAt).toBe(GUIDES[0].publishedAt);
    const input = { title: "A brand new guide", summary: "Ten characters at least", body: "Body ".repeat(20), image: g.image, published: true };
    const both = await Promise.allSettled([saveGuide(db, me, input), saveGuide(db, me, input)]);
    expect([both.filter((x) => x.status === "fulfilled").length, await count("guide_posts WHERE slug = 'a-brand-new-guide'")]).toEqual([1, 1]);
  });
  it("V18 the HTML site map (async page) drops a hidden guide", async () => {
    Object.assign(globalThis, { React });
    const g = (await deskGuides(db)).find((x) => x.slug === GUIDES[3].slug)!;
    await saveGuide(db, staff(), { ...g, published: false });
    const Page = (await import("@/app/sitemap/page")).default as () => Promise<Parameters<typeof renderToStaticMarkup>[0]>;
    const html = renderToStaticMarkup(createElement("div", null, await Page()));
    expect(html).not.toContain(`/blog/${g.slug}"`);
  });
});

describe("further checks", () => {
  it("V19 a declined price can be ended with cancel_repair, and the repairer's job goes too", async () => {
    const { cancelServiceRequest } = await import("@/lib/service-ops");
    const r = await report();
    const { workOrderId } = await price(r, (await vendor("alpha")).vendorId);
    await decideAsOwner(db, { ...owner, correlationId: cid() }, { target: "quote", id: (await rows(`SELECT id FROM quotes WHERE work_order_id = $1`, [workOrderId]))[0].id, decision: "declined" });
    await cancelServiceRequest(db, { requestId: r, reason: "owner said no", actorAccountId: admin, correlationId: cid() });
    expect((await rows(`SELECT status FROM work_orders WHERE id = $1`, [workOrderId]))[0].status).toBe("cancelled");
  });
});

describe("the four business rules", () => {
  const paid = async (months: string[]) => { for (const m of months) await recordRent(db, staff(), { tenancyId, periodKey: m, amountPaise: 2000000, reference: `P-${m}` }); };
  const toNovember = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];
  const leave = async () => {
    await db.query(`INSERT INTO deposit_obligations (tenancy_id, expected_paise) VALUES ($1, 4000000)`, [tenancyId]);
    await recordDeposit(db, staff(), { tenancyId, amountPaise: 4000000, reference: "DEP-1" });
    return moveTenantOut(db, staff(), { tenancyId, condition: "good", notes: "Left", photoIds: [], keysReturned: true, approvedDeductionsPaise: 0, leftOn: "2026-12-26" });
  };
  const collected = async () => Number((await rows(`SELECT SUM(CASE WHEN direction = 'credit' THEN amount_paise ELSE -amount_paise END) AS n FROM ledger_entries WHERE account_code = 'rent_collected'`))[0].n);

  it("a repair the tenant paid for comes off the rent only after the owner's yes, and is the owner's cost", async () => {
    await runRounds(db);
    await recordTenantBill(db, { requestId: await report(), amountPaise: 150000, billNumber: "T-1", actorAccountId: admin, correlationId: cid() });
    expect(await count("payments")).toBe(0);
    const bill = (await rows(`SELECT id FROM tenant_bills`))[0].id;
    await decideAsOwner(db, { ...owner, correlationId: cid() }, { target: "tenant_bill", id: bill, decision: "approved" });
    await runRounds(db);
    expect(Number((await rows(`SELECT SUM(allocated_paise) AS n FROM payment_allocations`))[0].n)).toBe(150000);
    expect(Number((await rows(`SELECT SUM(amount_paise) AS n FROM ledger_entries WHERE account_code = 'vendor_payable'`))[0].n)).toBe(150000);
  });
  it("unpaid rent comes off the deposit and counts as paid", async () => {
    await runRounds(db);
    await paid(toNovember);
    const { refundBalancePaise } = await leave();
    expect(refundBalancePaise).toBe(4000000 - 1677400);
    expect(await count("charges WHERE status NOT IN ('paid', 'waived')")).toBe(0);
    expect(await collected()).toBe(6 * 2000000 + 1677400);
  });
  it("whole months paid ahead go back; unused days go back only if the owner says so", async () => {
    await runRounds(db);
    await paid([...toNovember, "2026-12", "2027-01"]);
    const { refundBalancePaise, unusedRentPaise } = await leave();
    expect([refundBalancePaise, unusedRentPaise]).toEqual([6000000, 322600]);
    await expect(recordDepositReturn(db, staff(), { tenancyId, reference: "BACK" })).rejects.toThrow("UNUSED_RENT_WAITING");
    await decideAsOwner(db, { ...owner, correlationId: cid() }, { target: "unused_rent", id: tenancyId, decision: "approved" });
    expect(Number((await rows(`SELECT refunded_paise FROM deposit_obligations`))[0].refunded_paise)).toBe(6322600);
    expect(await collected()).toBe(6 * 2000000 + 1677400);
  });
  it("only the tenant reopens a closed repair", async () => {
    const r = await report();
    await closeServiceRequest(db, { requestId: r, resolutionNotes: "done", actorAccountId: admin, correlationId: cid() });
    const by = (who: typeof tenant) => reopenAsTenant(db, { requestId: r, personId: who.personId, actorAccountId: who.accountId, correlationId: cid() });
    await expect(by(owner)).rejects.toThrow("REQUEST_NOT_REOPENABLE");
    await by(tenant);
    expect((await rows(`SELECT status FROM service_requests WHERE id = $1`, [r]))[0].status).toBe("reopened");
    await expect(by(tenant)).rejects.toThrow("REQUEST_NOT_REOPENABLE");
  });
  it("one rent reminder per tenant, and the manager hears of a repair a day past its deadline", async () => {
    const r = await report();
    await db.query(`UPDATE service_requests SET sla_due_at = NOW() - INTERVAL '2 days' WHERE id = $1`, [r]);
    await runRounds(db);
    expect((await waiting("tenant@v.test")).filter((m) => /Your rent/.test(m.body))).toHaveLength(1);
    expect((await waiting("admin@v.test")).filter((m) => /past its deadline/.test(m.body))).toHaveLength(1);
  });
});

describe("files and messages", () => {
  it("shows a repair's and a tenancy's files to its own people only", async () => {
    const r = await report();
    const other = await user("other@v.test", "vendor_manager", "organisation", crypto.randomUUID());
    for (const of of ["request", "tenancy"] as const) {
      const id = of === "request" ? r : tenancyId;
      for (const who of [admin, owner.accountId, tenant.accountId]) expect(await canUseFiles(db, who, of, id)).toBe(true);
      expect(await canUseFiles(db, other.accountId, of, id)).toBe(false);
    }
  });
  it("keeps an earlier owner's time closed to the next owner", async () => {
    const r = await report();
    await db.query(
      `INSERT INTO management_agreements (property_id, owner_person_id, status, effective_until, service_scope, fee_type, fee_value) VALUES ((SELECT property_id FROM service_requests WHERE id = $1), $2, 'terminated', NOW() + INTERVAL '1 minute', 'full_management', 'percentage', 0)`,
      [r, tenant.personId]
    );
    expect(await canUseFiles(db, owner.accountId, "request", r)).toBe(false);
    expect(await canUseFiles(db, tenant.accountId, "request", r)).toBe(true);
    await db.query(`DELETE FROM management_agreements WHERE owner_person_id = $1`, [tenant.personId]);
  });
  it("never lets an uploader's file name mark it for destruction", () => {
    expect(keptName("erase-pending")).toBe("file-erase-pending");
    expect(keptName("docs/erase-pending")).toBe("file-erase-pending");
    expect(keptName("receipt.pdf")).toBe("receipt.pdf");
  });
  it("sends by itself only when the name cannot spell a link", () => {
    const send = (name: string) => safeToSend(`Hello ${name}. Your visit is booked. Ibhan`, name);
    for (const name of ["Priya Das", "Dr. A. Sen", "Mary-Jane O'Neil", "\u09aa\u09cd\u09b0\u09bf\u09af\u09bc\u09be \u09a6\u09be\u09b8", "E2E Tenant"]) expect(send(name)).toBe(true);
    for (const name of ["bad.com", "http://bad", "203.0.113.5", "x/\"https://bad.com", "ibhanproperty@gmail.com.co", "\u09a6\u09be.\u09ad\u09be\u09b0\u09a4", "Call 98765 43210", "Call 98,76,54,32,10", "Call \u09ef\u09ee\u09ed\u09ec\u09eb", "9. 8. 7. 6. 5", "bad\u3002com"]) {
      expect(send(name)).toBe(false);
    }
    expect(safeToSend("Hello bad.com. Your visit is booked.", "Priya Das")).toBe(false);
  });
  it("chases money a second time only when a person says so", () => {
    expect(goesByItself("your_turn", "turn:rent:abc:1")).toBe(true);
    expect(goesByItself("your_turn", "turn:rent:abc:7")).toBe(false);
    expect(goesByItself("your_turn", "turn:notice:abc")).toBe(false);
    expect(goesByItself("visit_booked", "visit:abc")).toBe(true);
    expect(goesByItself("flat_match", "match:abc")).toBe(false);
  });
});
