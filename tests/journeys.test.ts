import { pageRoles } from "@/lib/auth";
import { queueTurnNotices } from "@/lib/notices";
import { addPhoto } from "./photo";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDbClient, runMigrations, type DbClient } from "@/db/client";
import { acceptInvitation, createPersonAndInvitation } from "@/lib/auth";
import { DESK_ACTIONS, type DeskActionName } from "@/lib/desk-actions";
import { loadDesk } from "@/lib/desk";
import { flatTodos } from "@/lib/desk-todos";
import { loadOwnerFlats } from "@/lib/flats";
import { listingPhotosChanged, releaseExpiredReservations } from "@/lib/listings";
import { acceptOffer, decideAsOwner } from "@/lib/owner-decisions";
import { rentForMonth } from "@/lib/rent";
import { acceptApplicationAndReserve, createListingDraft, getPublicListings, publishListing, submitApplication } from "@/lib/rentals";
import { answerJob, createServiceRequest, reopenServiceRequest } from "@/lib/service-ops";
import { retrieveAuthorizedDocument, type StorageAdapter } from "@/lib/vault";
import { bookVisit, closeVisit, freeVisitTimes, getVisit, moveVisit } from "@/lib/visits";

const correlationId = "journey";
const PASSWORD = "Journey-test-pass-1";
let db: DbClient;
let staff: { accountId: string; correlationId: string };
let owner: { accountId: string; personId: string; correlationId: string };
let propertyId: string;
let listingId: string;
let slug: string;
let tenancyId: string;

/** Runs a desk step the way the route does: check the form, then act. */
async function desk<T = Record<string, unknown>>(name: DeskActionName, input: object): Promise<T> {
  const step = DESK_ACTIONS[name] as { schema: { parse: (i: unknown) => unknown }; run: (d: DbClient, a: typeof staff, i: unknown) => Promise<unknown> };
  return (await step.run(db, staff, step.schema.parse(input))) as T;
}
const flat = async () => (await loadDesk(db)).flats.find((f) => f.id === propertyId)!;
const todos = async (now?: number) => flatTodos(await flat(), now).map((t) => t.text);
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
async function paper(classification: string): Promise<string> {
  const res = await db.query<{ id: string }>(
    `INSERT INTO documents (classification, owner_entity_type, owner_entity_id, storage_key, original_filename, mime_type, size_bytes, sha256_hash, access_policy)
     VALUES ($1, 'property', $2, gen_random_uuid()::text, 'paper.pdf', 'application/pdf', 10, 'x', 'private') RETURNING id`,
    [classification, propertyId]
  );
  return res.rows[0].id;
}
const firstRent = () => rentForMonth({ start: day(0), end: day(330), rentPaise: 2_500_000, dueDay: 5, changes: [] }, day(0).slice(0, 7)).amountPaise;
async function approveListing() {
  await decideAsOwner(db, owner, { target: "listing", id: listingId, decision: "approved", version: (await loadOwnerFlats(db, owner))[0].listing!.version });
}
async function accept(applicationId: string) {
  await expect(acceptApplicationAndReserve(db, { applicationId, decidedByAccountId: staff.accountId, correlationId })).rejects.toThrow("OWNER_APPROVAL_REQUIRED");
  await desk("send_to_owner", { target: "application", id: applicationId, summary: "Works at a bank. Papers checked." });
  const { version } = (await loadOwnerFlats(db, owner))[0].applicants.find((a) => a.id === applicationId)!;
  await decideAsOwner(db, owner, { target: "application", id: applicationId, decision: "approved", version });
  await acceptApplicationAndReserve(db, { applicationId, decidedByAccountId: staff.accountId, correlationId });
}
async function applicant(name: string): Promise<string> {
  const p = await db.query<{ id: string }>(`INSERT INTO persons (full_name, email) VALUES ($1, $2) RETURNING id`, [name, `${name.split(" ")[0].toLowerCase()}@example.test`]);
  return (await submitApplication(db, { listingId, applicantPersonId: p.rows[0].id, proposedRentPaise: 2_500_000, proposedMoveIn: day(10), consentGiven: true, correlationId })).applicationId;
}

beforeAll(async () => {
  db = await createDbClient({ dataDir: "memory://" });
  await runMigrations(db);
  const invite = await createPersonAndInvitation(db, { fullName: "Staff One", email: "staff@example.test", role: "admin", scopeType: "global", correlationId });
  staff = { ...(await acceptInvitation(db, { rawToken: invite.rawToken, password: PASSWORD, correlationId })), correlationId };
});
afterAll(() => db.close());

describe("owner, renter and repairer journeys", () => {
  it("takes an owner from a written offer to a running agreement", async () => {
    const offer = await desk<{ propertyId: string; agreementId: string; inviteToken: string }>("prepare_offer", {
      fullName: "Rina Sen", email: "rina@example.test", serviceScope: "full_management", visitFrequency: "monthly",
      feeType: "percentage", feeValue: 7.5, placementFeePaise: 100_000,
      flat: { newComplex: "Test Towers", newComplexAddress: "Joka, Kolkata", unit: "C-704", bhk: 2, furnishing: "semi_furnished" },
    });
    propertyId = offer.propertyId;
    owner = { ...(await acceptInvitation(db, { rawToken: offer.inviteToken, password: PASSWORD, correlationId })), correlationId };
    expect((await loadOwnerFlats(db, owner))[0].agreement?.fee_value).toBe(7.5);

    await expect(acceptOffer(db, { ...owner, personId: staff.accountId }, { agreementId: offer.agreementId, fullName: "Someone Else" })).rejects.toThrow("ALREADY_ANSWERED");
    await acceptOffer(db, owner, { agreementId: offer.agreementId, fullName: "Rina Sen" });
    await expect(desk("start_management", { agreementId: offer.agreementId })).rejects.toThrow();
    await desk("attach_agreement", { agreementId: offer.agreementId, documentId: await paper("agreement") });
    await desk("check_ownership", { ownershipId: (await flat()).owner!.ownership_id, decision: "verified" });
    await desk("start_management", { agreementId: offer.agreementId });
    expect((await flat()).agreement?.status).toBe("active");
    expect(await todos()).toEqual(["Visit the flat and record that it is ready"]);
  });

  it("shows a second person claiming the flat nothing about the first owner", async () => {
    const vault = { get: async () => Buffer.from("x") } as unknown as StorageAdapter;
    const open = (documentId: string, who: { accountId: string }) => retrieveAuthorizedDocument(db, vault, { documentId, requestingAccountId: who.accountId, correlationId });
    const invite = await createPersonAndInvitation(db, { fullName: "Other Claimant", email: "other@example.test", role: "owner", scopeType: "property", scopeId: propertyId, correlationId });
    const other = await acceptInvitation(db, { rawToken: invite.rawToken, password: PASSWORD, correlationId });
    const claim = await db.query<{ id: string }>(`INSERT INTO ownerships (property_id, person_id, relationship_type, authority_scope) VALUES ($1, $2, 'owner', 'full') RETURNING id`, [propertyId, other.personId]);
    const [proof, bill, theirs] = [await paper("verification_evidence"), await paper("invoice"), await paper("verification_evidence")];
    await db.query(`UPDATE documents SET uploaded_by = $2 WHERE id = $1`, [proof, owner.accountId]);
    await db.query(`UPDATE documents SET uploaded_by = $2 WHERE id = $1`, [theirs, other.accountId]);

    const [seen] = await loadOwnerFlats(db, other);
    expect(seen.owner?.full_name).toBe("Other Claimant");
    expect(seen.agreement).toBeNull();
    expect(seen.papers.map((p) => p.id)).toEqual([theirs]);
    for (const id of [proof, bill]) await expect(open(id, other)).rejects.toThrow("FORBIDDEN");
    await open(theirs, other);

    const [mine] = await loadOwnerFlats(db, owner);
    expect(mine.owner?.full_name).toBe("Rina Sen");
    expect(mine.agreement?.status).toBe("active");
    expect(mine.papers.map((p) => p.id)).toEqual(expect.arrayContaining([proof, bill, mine.agreement!.signed_document_id]));
    await open(mine.agreement!.signed_document_id!, owner);
    await open(bill, owner);
    await expect(open(theirs, owner)).rejects.toThrow("FORBIDDEN");
    await db.query(`UPDATE ownerships SET verification_status = 'rejected' WHERE id = $1`, [claim.rows[0].id]);
  });

  it("publishes only after a visit and the owner's yes, and keeps private details out", async () => {
    const draft = { propertyId, publicSlug: "bright-2-bhk", monthlyRentPaise: 2_500_000, securityDepositPaise: 5_000_000, availableFrom: day(0), actorAccountId: staff.accountId, correlationId };
    await expect(createListingDraft(db, { ...draft, headline: "Bright home, C 704", description: "Two balconies and morning light." })).rejects.toThrow("UNIT_NUMBER_IN_TEXT");
    ({ listingId } = await createListingDraft(db, { ...draft, headline: "Bright 2 BHK with a balcony", description: "Two balconies and morning light.", amenities: ["lift"] }));
    await addPhoto(db, listingId);
    const publish = () => publishListing(db, { listingId, actorAccountId: staff.accountId, correlationId });
    await expect(publish()).rejects.toThrow("PROPERTY_NOT_READY_FOR_PUBLICATION");
    await desk("record_visit", { propertyId, inspectionType: "readiness", condition: "good", notes: "Clean and ready." });
    await expect(publish()).rejects.toThrow("OWNER_APPROVAL_REQUIRED");
    await desk("send_to_owner", { target: "listing", id: listingId });
    expect(await todos()).toEqual(["Waiting for the owner to approve the listing"]);
    const read = (await loadOwnerFlats(db, owner))[0].listing!.version;
    // Staff lower the price while the owner still has the old one on screen.
    const cheaper = (await flat()).listing!;
    await desk("edit_listing", { listingId, headline: cheaper.headline, description: cheaper.description, monthlyRentPaise: 2_400_000, securityDepositPaise: 5_000_000, availableFrom: day(0), amenities: ["lift"], bhk: 2, furnishing: "semi_furnished", expectedVersion: cheaper.version });
    await desk("send_to_owner", { target: "listing", id: listingId });
    await expect(decideAsOwner(db, owner, { target: "listing", id: listingId, decision: "approved", version: read })).rejects.toThrow("VERSION_CONFLICT");
    await desk("edit_listing", { listingId, headline: cheaper.headline, description: cheaper.description, monthlyRentPaise: 2_500_000, securityDepositPaise: 5_000_000, availableFrom: day(0), amenities: ["lift"], bhk: 2, furnishing: "semi_furnished", expectedVersion: (await flat()).listing!.version });
    await desk("send_to_owner", { target: "listing", id: listingId });
    await approveListing();
    expect(await todos()).toEqual(["Publish the listing"]);
    await publish();
    expect(await todos()).toEqual([]);
    expect(await todos(Date.now() + 40 * 86_400_000)).toEqual(["Check the flat is still free at this rent", "The regular visit is due"]);
    const [pub] = await getPublicListings(db);
    slug = pub.public_slug;
    expect(JSON.stringify(pub)).not.toMatch(/704|Rina/);

    const l = (await flat()).listing!;
    const edit = { listingId, headline: l.headline, description: l.description, monthlyRentPaise: 2_500_000, securityDepositPaise: 5_000_000, availableFrom: day(1), amenities: ["lift"], bhk: 2, furnishing: "semi_furnished" };
    expect(await desk("edit_listing", { ...edit, expectedVersion: l.version })).toEqual({ needsOwner: false });
    await expect(desk("edit_listing", { ...edit, expectedVersion: l.version })).rejects.toThrow("VERSION_CONFLICT");
    expect(await getPublicListings(db)).toHaveLength(1);
    // New words leave the site until the owner has read them.
    expect(await desk("edit_listing", { ...edit, headline: "Bright 2 BHK near the metro", expectedVersion: (await flat()).listing!.version })).toEqual({ needsOwner: true });
    expect(await getPublicListings(db)).toHaveLength(0);
    await expect(publish()).rejects.toThrow("OWNER_APPROVAL_REQUIRED");
    await desk("send_to_owner", { target: "listing", id: listingId });
    await approveListing();
    await publish();
    // So do new photos.
    await db.transaction((tx) => listingPhotosChanged(tx, listingId));
    expect(await getPublicListings(db)).toHaveLength(0);
    await desk("send_to_owner", { target: "listing", id: listingId });
    await approveListing();
    await publish();
    await desk("move_listing", { listingId, move: "pause" });
    expect(await getPublicListings(db)).toHaveLength(0);
    await expect(freeVisitTimes(db, slug)).rejects.toThrow("LISTING_NOT_AVAILABLE");
    await publish();
  });

  it("books, moves and cancels a visit without double booking", async () => {
    const [first, second] = await freeVisitTimes(db, slug);
    const renter = { listingId, fullName: "Asha Roy", phone: "+91 90000 11111", source: "website_tenant" as const, consentGiven: true, correlationId };
    const { manageToken } = await bookVisit(db, { ...renter, startAt: first });
    await expect(bookVisit(db, { ...renter, startAt: second })).rejects.toThrow("VISIT_ALREADY_BOOKED");
    await expect(bookVisit(db, { ...renter, phone: "+91 90000 22222", startAt: first })).rejects.toThrow("APPOINTMENT_CONFLICT");
    expect(await freeVisitTimes(db, slug)).not.toContain(first);
    await moveVisit(db, { token: manageToken }, second, { correlationId });
    expect(new Date((await getVisit(db, manageToken)).startAt).getTime()).toBe(new Date(second).getTime());
    await closeVisit(db, { token: manageToken }, "cancelled", { correlationId });
    await expect(moveVisit(db, { token: manageToken }, first, { correlationId })).rejects.toThrow("VISIT_CLOSED");
    await expect(getVisit(db, "a-made-up-key-that-is-long")).rejects.toThrow("VISIT_NOT_FOUND");
    // Only the latest news is left to send, so nobody gets an old time.
    expect((await loadDesk(db)).messages.map((m) => m.subject)).toEqual(["Your visit is cancelled"]);
    const queued = await db.query(`SELECT 1 FROM outbox_events WHERE event_type = 'notification.send' AND status <> 'succeeded'`);
    expect(queued.rows).toHaveLength(1);
  });

  it("frees a flat when a hold runs out, then moves a tenant in", async () => {
    const late = await applicant("Late Person");
    const keen = await applicant("Keen Person");
    await accept(late);
    expect(await releaseExpiredReservations(db)).toBe(0);
    await db.query(`UPDATE applications SET reservation_expires_at = NOW() - INTERVAL '1 minute' WHERE id = $1`, [late]);
    expect(await releaseExpiredReservations(db)).toBe(1);
    await accept(keen);
    ({ tenancyId } = await desk<{ tenancyId: string }>("move_tenant_in", {
      propertyId, applicationId: keen, agreementDocumentId: await paper("agreement"), notes: "Meter read, keys given.",
      startDate: day(0), endDate: day(330), monthlyRentPaise: 2_500_000, securityDepositPaise: 5_000_000,
    }));
  });

  // The days of this month paid for but not lived in. The owner says whether they go back.
  const unusedRent = () => {
    const [y, m] = day(0).split("-").map(Number);
    return firstRent() - Math.round(2_500_000 / new Date(Date.UTC(y, m, 0)).getUTCDate() / 100) * 100;
  };
  const backToTenant = () => 4_700_000 + unusedRent();

  it("counts part-paid rent, and refunds the deposit that was really received", async () => {
    const month = day(0).slice(0, 7);
    const first = firstRent();
    const half = Math.floor(first / 2);
    const pay = (amountPaise: number, reference: string, periodKey = month) => desk("record_rent", { tenancyId, periodKey, amountPaise, reference });
    expect(await pay(half, "UTR-1")).toEqual({ chargeStatus: "partial" });
    expect((await flat()).rent.map((r) => [Number(r.amount_paise), r.due_date])).toEqual([[first, day(0).endsWith("-01") ? `${month}-05` : day(0)]]);
    await expect(pay(half, "UTR-1")).rejects.toThrow("PAYMENT_ALREADY_RECORDED");
    await expect(pay(first, "UTR-2")).rejects.toThrow("PAYMENT_ABOVE_DUE");
    await expect(pay(1000, "UTR-2", "2020-01")).rejects.toThrow("MONTH_OUTSIDE_TENANCY");
    // A payment typed by mistake is undone, and its reference can be used again.
    await desk("undo_payment", { paymentId: (await flat()).rent[0].payments[0].id, reason: "Typed by mistake" });
    expect((await flat()).rent[0]).toMatchObject({ status: "due", payments: [] });
    expect(await pay(half, "UTR-1")).toEqual({ chargeStatus: "partial" });
    expect(await pay(first - half, "UTR-2")).toEqual({ chargeStatus: "paid" });
    await desk("record_deposit", { tenancyId, amountPaise: 1_000_000, reference: "UTR-0" });
    await expect(desk("record_deposit", { tenancyId, amountPaise: 1_000_000, reference: "utr-0" })).rejects.toThrow("PAYMENT_ALREADY_RECORDED");
    expect(Number((await flat()).tenancy!.deposit_received_paise)).toBe(1_000_000);
    await desk("record_deposit", { tenancyId, amountPaise: 4_000_000, reference: "UTR-3" });
    await expect(desk("record_deposit", { tenancyId, amountPaise: 1, reference: "UTR-4" })).rejects.toThrow("DEPOSIT_ABOVE_AGREED");
  });

  it("gets a repair priced, approved by the owner, scheduled by the repairer and finished", async () => {
    const { requestId } = await createServiceRequest(db, { propertyId, requesterAccountId: owner.accountId, category: "plumbing", description: "Tap drips", correlationId });
    const { workOrderId } = await desk<{ workOrderId: string }>("price_repair", { requestId, newVendor: "Joka Plumbing", amountPaise: 90_000, scopeText: "Change the washer" });
    expect((await loadDesk(db)).vendors.map((v) => v.name)).toEqual(["Joka Plumbing"]);
    const finish = { workOrderId, invoiceNumber: "B-1", amountPaise: 90_000, notes: "No drip after an hour." };
    await expect(desk("finish_repair", finish)).rejects.toThrow("OWNER_APPROVAL_REQUIRED");
    await queueTurnNotices(db);
    const turns = (await db.query<{ body_preview: string; idempotency_key: string }>(`SELECT body_preview, idempotency_key FROM communications WHERE purpose = 'your_turn'`)).rows;
    expect(turns.map((t) => t.body_preview).join()).toContain("A repair price is waiting for your approval.");
    expect(turns.map((t) => t.body_preview + t.idempotency_key).join()).not.toContain("undefined");
    await decideAsOwner(db, owner, { target: "quote", id: (await flat()).repairs[0].quote_id!, decision: "approved" });

    await expect(answerJob(db, owner, { workOrderId, startAt: new Date(Date.now() + 86_400_000).toISOString() })).rejects.toThrow("JOB_NOT_OPEN");
    const org = await db.query<{ organisation_id: string }>(`SELECT organisation_id FROM vendors`);
    const invite = await createPersonAndInvitation(db, { fullName: "Vendor Boss", email: "vendor@example.test", role: "vendor_manager", scopeType: "organisation", scopeId: org.rows[0].organisation_id, correlationId });
    const vendor = { ...(await acceptInvitation(db, { rawToken: invite.rawToken, password: PASSWORD, correlationId })), correlationId };
    await answerJob(db, vendor, { workOrderId, startAt: new Date(Date.now() + 86_400_000).toISOString() });
    expect((await flat()).repairs[0].work_status).toBe("scheduled");
    // The repairer reports it finished; staff still check and close.
    await answerJob(db, vendor, { workOrderId, done: true });
    expect((await flat()).repairs[0].work_status).toBe("qa_pending");
    await desk("finish_repair", finish);
    expect((await flat()).repairs[0].status).toBe("closed");
  });

  it("sends the report and closes the tenancy", async () => {
    await desk("send_report", { propertyId, periodKey: day(0).slice(0, 7) });
    const report = (await loadOwnerFlats(db, owner))[0].reports[0];
    expect(Number(report.management_fee_paise)).toBe(Math.round(firstRent() * 0.075));
    expect(Number(report.placement_fee_paise)).toBe(100_000);
    expect(Number(report.net_payable_paise)).toBe(firstRent() - 90_000 - Math.round(firstRent() * 0.075) - 100_000);
    await db.query(`INSERT INTO owner_statements (property_id, owner_person_id, period_key) SELECT $1, person_id, '2020-01' FROM accounts WHERE id = $2`, [propertyId, staff.accountId]);
    expect((await loadOwnerFlats(db, owner))[0].reports.map((r) => r.id)).toEqual([report.id]);
    await desk("fee_paid", { statementId: report.id, reference: "UTR-9" });
    expect((await loadOwnerFlats(db, owner))[0].reports[0].status).toBe("settled");
    await expect(desk("move_tenant_out", { tenancyId, condition: "good", notes: "Left clean.", keysReturned: true, approvedDeductionsPaise: 5_000_001 })).rejects.toThrow("DEDUCTION_ABOVE_DEPOSIT");
    expect(await desk("move_tenant_out", { tenancyId, condition: "good", notes: "Left clean.", keysReturned: true, approvedDeductionsPaise: 300_000, leftOn: day(0) })).toEqual({ refundBalancePaise: 4_700_000, unusedRentPaise: unusedRent() });
    // Nothing to ask about on the last day of a month.
    if (unusedRent()) await decideAsOwner(db, owner, { target: "unused_rent", id: tenancyId, decision: "approved" });
    expect((await flat()).tenancy).toBeNull();
    const grants = await db.query(`SELECT 1 FROM role_grants WHERE role = 'tenant' AND scope_id = $1 AND revoked_at IS NULL`, [tenancyId]);
    expect(grants.rows).toEqual([]);
    await desk("record_deposit_return", { tenancyId, reference: "BACK-1" });
    expect((await flat()).past[0].deposit_returned_on).not.toBeNull();
    await expect(desk("record_deposit_return", { tenancyId, reference: "BACK-2" })).rejects.toThrow("NOT_OPEN");
  });

  it("lets the flat again, with a new yes from the owner at every step", async () => {
    const left = (await loadOwnerFlats(db, owner))[0].past[0];
    // Postgres sends large numbers back as text.
    expect([left.tenant_name, Number(left.deposit_deducted_paise), Number(left.deposit_to_return_paise)]).toEqual(["Keen Person", 300_000, backToTenant()]);
    // Their login still opens the home page, where the deposit settlement is.
    const party = (await db.query<{ person_id: string }>(`SELECT person_id FROM tenancy_parties WHERE tenancy_id = $1`, [tenancyId])).rows[0];
    expect(await pageRoles(db, crypto.randomUUID(), party.person_id)).toEqual(["tenant"]);
    const terms = { propertyId, agreementDocumentId: await paper("agreement"), notes: "Meter read, keys given.", startDate: day(0), endDate: day(330), monthlyRentPaise: 2_500_000, securityDepositPaise: 5_000_000 };
    const stranger = { fullName: "New Stranger", email: "stranger@example.test" };
    await expect(desk("move_tenant_in", { ...terms, tenant: stranger })).rejects.toThrow("NEW_TENANT_NEEDS_OWNER");

    // Only a readiness visit without a defect makes the flat ready.
    await desk("record_visit", { propertyId, inspectionType: "preventive", condition: "good", notes: "Looks fine." });
    expect((await flat()).readiness_status).not.toBe("ready");
    await desk("record_visit", { propertyId, inspectionType: "readiness", condition: "defect", notes: "Broken switch." });
    expect((await flat()).readiness_status).toBe("remediation_required");
    await desk("record_visit", { propertyId, inspectionType: "readiness", condition: "good", notes: "Switch fixed." });
    expect((await flat()).readiness_status).toBe("ready");

    await desk("move_listing", { listingId, move: "reopen" });
    await addPhoto(db, listingId);
    const publish = () => publishListing(db, { listingId, actorAccountId: staff.accountId, correlationId });
    await expect(publish()).rejects.toThrow("OWNER_APPROVAL_REQUIRED");
    await desk("send_to_owner", { target: "listing", id: listingId });
    await approveListing();
    await publish();

    const [other, second] = [await applicant("Passed Person"), await applicant("Second Tenant")];
    const person = (await db.query<{ id: string }>(`SELECT id FROM persons WHERE full_name = 'Second Tenant'`)).rows[0].id;
    await db.query(`INSERT INTO leads (source, intent, full_name, email, status, consent_given, idempotency_key) VALUES ('website_tenant', 'tenant_enquiry', 'Second Tenant', 'second@example.test', 'submitted', TRUE, 'second-1')`);
    const login = await createPersonAndInvitation(db, { fullName: "Second Tenant", email: "second@example.test", role: "tenant", scopeType: "tenancy", scopeId: tenancyId, correlationId });
    const tenant = await acceptInvitation(db, { rawToken: login.rawToken, password: PASSWORD, correlationId });
    await accept(second);
    await expect(desk("move_tenant_in", { ...terms, applicationId: second, monthlyRentPaise: 2_000_000 })).rejects.toThrow("RENT_NOT_APPROVED");
    const { tenancyId: next } = await desk<{ tenancyId: string }>("move_tenant_in", { ...terms, applicationId: second });
    await expect(desk("move_tenant_in", { ...terms, applicationId: second })).rejects.toThrow();

    const status = Object.fromEntries((await flat()).applicants.map((a) => [a.id, a.status]));
    expect([status[second], status[other]]).toEqual(["moved_in", "expired"]);
    expect((await db.query<{ status: string }>(`SELECT status FROM leads WHERE converted_person_id = $1`, [person])).rows).toEqual([{ status: "converted" }]);
    // Their login opens the new home at once. The last tenancy takes no more repair requests.
    await createServiceRequest(db, { propertyId, tenancyId: next, requesterAccountId: tenant.accountId, category: "plumbing", description: "Tap drips", correlationId });
    await expect(createServiceRequest(db, { propertyId, tenancyId, requesterAccountId: tenant.accountId, category: "plumbing", description: "Tap drips", correlationId })).rejects.toThrow("TENANCY_NOT_ACTIVE");

    // The owner decides on a renewal, and the rent stays the same until the current agreement ends.
    await expect(desk("propose_renewal", { tenancyId: next, newEndDate: day(330), newMonthlyRentPaise: 2_700_000 })).rejects.toThrow("RENEWAL_END_DATE_MUST_EXTEND_TERM");
    await desk("propose_renewal", { tenancyId: next, newEndDate: day(700), newMonthlyRentPaise: 2_700_000 });
    expect((await flat()).tenancy!.end_date).toBe(day(330));
    await decideAsOwner(db, owner, { target: "renewal", id: (await loadOwnerFlats(db, owner))[0].renewal!.id, decision: "approved" });
    const renewed = (await flat()).tenancy!;
    expect([renewed.end_date, Number(renewed.monthly_rent_paise)]).toEqual([day(700), 2_500_000]);
  });

  it("offers a price again when a finished repair comes back, and keeps one row for it", async () => {
    const { request_id: requestId } = (await flat()).repairs.find((r) => r.status === "closed")!;
    await reopenServiceRequest(db, { requestId, reason: "It drips again", actorAccountId: staff.accountId, correlationId });
    const rows = async () => (await flat()).repairs.filter((r) => r.request_id === requestId);
    expect(await rows()).toMatchObject([{ work_order_id: null, quote_id: null }]);
    const { workOrderId } = await desk<{ workOrderId: string }>("price_repair", { requestId, vendorId: (await loadDesk(db)).vendors[0].id, amountPaise: 50_000, scopeText: "New washer" });
    await decideAsOwner(db, owner, { target: "quote", id: (await rows())[0].quote_id!, decision: "approved" });
    await desk("finish_repair", { workOrderId, invoiceNumber: "B-2", amountPaise: 50_000, notes: "Dry after an hour." });
    expect(await rows()).toMatchObject([{ status: "closed", work_order_id: workOrderId }]);
  });
});
