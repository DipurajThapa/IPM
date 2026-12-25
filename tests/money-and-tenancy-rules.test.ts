import { addPhoto } from "./photo";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createDbClient, runMigrations, type DbClient } from "@/db/client";
import { acceptInvitation, createPersonAndInvitation } from "@/lib/auth";
import { todayInIndia } from "@/lib/dates";
import { loadDesk } from "@/lib/desk";
import { DESK_ACTIONS } from "@/lib/desk-actions";
import { loadOwnerFlats } from "@/lib/flats";
import { createTenantLink } from "@/lib/owner-onboarding";
import { acceptOffer, decideAsOwner } from "@/lib/owner-decisions";
import { acceptApplicationAndReserve, createListingDraft, publishListing, submitApplication } from "@/lib/rentals";
import { bookVisit, freeVisitTimes } from "@/lib/visits";

const correlationId = "second-review";
const PASSWORD = "Review-test-pass-1";
const day = (n: number) => new Date(Date.parse(`${todayInIndia()}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const monthOf = (n: number) => day(n).slice(0, 7);
let db: DbClient;
let staff: { accountId: string; personId: string; correlationId: string };
let tenancyId: string;
let managed: Awaited<ReturnType<typeof manage>>;

/* eslint-disable @typescript-eslint/no-explicit-any -- the desk steps take different inputs */
const desk = async <T = any>(name: keyof typeof DESK_ACTIONS, input: object): Promise<T> => {
  const step = DESK_ACTIONS[name] as any;
  return step.run(db, staff, step.schema.parse(input));
};
const flat = async (id: string) => (await loadDesk(db)).flats.find((f) => f.id === id)!;
const paper = async (propertyId: string) =>
  (await db.query<{ id: string }>(
    `INSERT INTO documents (classification, owner_entity_type, owner_entity_id, storage_key, original_filename, mime_type, size_bytes, sha256_hash, access_policy, uploaded_by)
     VALUES ('agreement', 'property', $1, gen_random_uuid()::text, 'a.pdf', 'application/pdf', 10, 'x', 'private', $2) RETURNING id`, [propertyId, staff.accountId])).rows[0].id;

async function manage(unit: string) {
  const offer = await desk("prepare_offer", { fullName: `Owner ${unit}`, email: `${unit}@example.test`, serviceScope: "full_management", visitFrequency: "monthly", feeType: "percentage", feeValue: 10, placementFeePaise: 0, flat: { newComplex: `Block ${unit}`, newComplexAddress: "Joka, Kolkata", unit, bhk: 2, furnishing: "unfurnished" } });
  const login = await acceptInvitation(db, { rawToken: offer.inviteToken, password: PASSWORD, correlationId });
  const owner = { accountId: login.accountId, personId: login.personId, correlationId };
  const ownershipId = (await flat(offer.propertyId)).owner!.ownership_id;
  await desk("check_ownership", { ownershipId, decision: "verified" });
  await expect(acceptOffer(db, owner, { agreementId: offer.agreementId, fullName: "xx" })).rejects.toThrow("NAME_DOES_NOT_MATCH");
  await acceptOffer(db, owner, { agreementId: offer.agreementId, fullName: `owner  ${unit}` });
  await desk("attach_agreement", { agreementId: offer.agreementId, documentId: await paper(offer.propertyId) });
  await desk("start_management", { agreementId: offer.agreementId });
  return { id: offer.propertyId as string, owner, ownershipId };
}

const existing = async (propertyId: string, more: object = {}) =>
  desk("move_tenant_in", { propertyId, agreementDocumentId: await paper(propertyId), notes: "Meter read", startDate: day(-70), endDate: day(200), monthlyRentPaise: 3_100_000, securityDepositPaise: 5_000_000, tenant: { fullName: "Omar Ali", email: "omar@example.test" }, ...more });

const ownerSays = async (target: "tenant" | "renewal", id: string) => decideAsOwner(db, managed.owner, { target, id, decision: "approved" });

beforeAll(async () => {
  db = await createDbClient({ dataDir: "memory://" });
  await runMigrations(db);
  const invite = await createPersonAndInvitation(db, { fullName: "Staff One", email: "staff@example.test", role: "admin", scopeType: "global", correlationId });
  staff = { ...(await acceptInvitation(db, { rawToken: invite.rawToken, password: PASSWORD, correlationId })), correlationId };
  managed = await manage("A-101");
});
afterAll(() => db.close());

it("counts an earlier tenant only after the owner confirms them", async () => {
  await expect(existing(managed.id, { endDate: day(-1) })).rejects.toThrow("AGREEMENT_ALREADY_OVER");
  ({ tenancyId } = await existing(managed.id));
  expect((await flat(managed.id)).tenancy!.status).toBe("move_in_pending");
  expect((await flat(managed.id)).rent).toEqual([]);
  // Until then the person named gets no login to it.
  await expect(createTenantLink(db, staff, tenancyId)).rejects.toThrow("TENANT_EMAIL_MISSING");
  await expect(desk("record_deposit", { tenancyId, amountPaise: 100, reference: "DEP-0" })).rejects.toThrow();
  await ownerSays("tenant", tenancyId);
  expect((await flat(managed.id)).tenancy!.status).toBe("active");
});

it("takes one transfer for two months and keeps an undo in its own month", async () => {
  // A second month, as if Ibhan had looked after the flat since last month.
  await db.query(`UPDATE management_agreements SET effective_from = $2::date WHERE property_id = $1`, [managed.id, `${monthOf(-31)}-01`]);
  const rent = (await flat(managed.id)).rent;
  expect(rent.map((r) => r.period_key)).toEqual([monthOf(0), monthOf(-31)]);
  const pay = (reference: string) => desk("record_rent", { tenancyId, periodKey: monthOf(-31), amountPaise: 6_200_000, reference, receivedOn: day(-31) });
  await pay("UTR-AB");
  expect((await flat(managed.id)).rent.map((r) => r.status)).toEqual(["paid", "paid"]);
  await expect(desk("record_rent", { tenancyId, periodKey: monthOf(0), amountPaise: 100, reference: "utr-ab" })).rejects.toThrow();
  await desk("undo_payment", { paymentId: rent.length && (await flat(managed.id)).rent[0].payments[0].id, reason: "Typed wrong" });
  await pay("UTR-CD");
  await desk("send_report", { propertyId: managed.id, periodKey: monthOf(-31) });
  expect(Number((await flat(managed.id)).reports[0].gross_rent_collected_paise)).toBe(6_200_000);
});

it("undoes a mistyped deposit and frees its reference", async () => {
  await desk("record_deposit", { tenancyId, amountPaise: 5_000_000, reference: "DEP-1" });
  await desk("undo_deposit", { receiptId: (await flat(managed.id)).tenancy!.deposit_receipts[0].id, reason: "Typed wrong" });
  expect(Number((await flat(managed.id)).tenancy!.deposit_received_paise)).toBe(0);
  await desk("record_deposit", { tenancyId, amountPaise: 5_000_000, reference: "DEP-1" });
});

it("drops a waiting renewal when notice is given, and charges only up to the day they left", async () => {
  const { renewalId } = await desk("propose_renewal", { tenancyId, newEndDate: day(500), newMonthlyRentPaise: 3_300_000 });
  await desk("tenant_notice", { tenancyId, reason: "Leaving soon" });
  await expect(ownerSays("renewal", renewalId)).rejects.toThrow("ALREADY_ANSWERED");
  await expect(desk("move_tenant_out", { tenancyId, condition: "good", notes: "Keys back", keysReturned: true, approvedDeductionsPaise: 0, leftOn: day(-80) })).rejects.toThrow("LEFT_BEFORE_START");
  await desk("undo_payment", { paymentId: (await flat(managed.id)).rent[0].payments[0].id, reason: "Typed wrong" });
  await desk("move_tenant_out", { tenancyId, condition: "good", notes: "Keys back", keysReturned: true, approvedDeductionsPaise: 0, leftOn: day(-31) });
  const after = await flat(managed.id);
  expect(after.past[0].end_date).toBe(day(-31));
  // This month is unpaid and they were gone, so nothing is owed for it.
  expect(after.rent.map((r) => r.period_key)).toEqual([monthOf(-31)]);
});

it("moves in at the deposit the owner was asked about, even if the listing changes later", async () => {
  const other = await manage("B-202");
  await desk("record_visit", { propertyId: other.id, inspectionType: "readiness", condition: "good", notes: "Fine" });
  const { listingId } = await createListingDraft(db, { propertyId: other.id, publicSlug: "block-b", headline: "Two rooms with light", description: "Morning light and a balcony.", monthlyRentPaise: 3_000_000, securityDepositPaise: 5_000_000, availableFrom: day(0), amenities: [], actorAccountId: staff.accountId, correlationId });
  await desk("send_to_owner", { target: "listing", id: listingId });
  await decideAsOwner(db, other.owner, { target: "listing", id: listingId, decision: "approved", version: (await loadOwnerFlats(db, other.owner))[0].listing!.version });
  await addPhoto(db, listingId);
  await publishListing(db, { listingId, actorAccountId: staff.accountId, correlationId });
  const [startAt] = await freeVisitTimes(db, "block-b");
  await bookVisit(db, { listingId, fullName: "Keen Renter", phone: "+91 90000 33333", source: "website_tenant", consentGiven: true, startAt, correlationId });
  const person = (await db.query<{ id: string }>(`INSERT INTO persons (full_name, email) VALUES ('Asha Roy', 'asha@example.test') RETURNING id`)).rows[0].id;
  const { applicationId } = await submitApplication(db, { listingId, applicantPersonId: person, proposedRentPaise: 3_000_000, proposedMoveIn: day(1), consentGiven: true, correlationId });
  await desk("send_to_owner", { target: "application", id: applicationId, summary: "Works nearby" });
  await decideAsOwner(db, other.owner, { target: "application", id: applicationId, decision: "approved", version: (await loadOwnerFlats(db, other.owner))[0].applicants[0].version });
  await db.query(`UPDATE listings SET security_deposit_paise = 100000 WHERE id = $1`, [listingId]);
  await acceptApplicationAndReserve(db, { applicationId, decidedByAccountId: staff.accountId, correlationId });
  const move = async (securityDepositPaise: number) => desk("move_tenant_in", { propertyId: other.id, applicationId, agreementDocumentId: await paper(other.id), notes: "Meter read", startDate: day(0), endDate: day(330), monthlyRentPaise: 3_000_000, securityDepositPaise });
  await expect(move(100_000)).rejects.toThrow("RENT_NOT_APPROVED");
  await move(5_000_000);
  // The flat is let, so the visit still booked is called off.
  expect((await db.query(`SELECT status FROM appointments WHERE property_id = $1`, [other.id])).rows).toEqual([{ status: "cancelled" }]);
});

it("opens the flat again when a refused ownership is put right", async () => {
  const seen = async () => (await loadOwnerFlats(db, managed.owner)).length;
  await desk("check_ownership", { ownershipId: managed.ownershipId, decision: "rejected" });
  expect(await seen()).toBe(0);
  await desk("check_ownership", { ownershipId: managed.ownershipId, decision: "verified" });
  expect(await seen()).toBe(1);
  // A retired flat stays closed, whatever is decided about its ownership.
  await desk("check_ownership", { ownershipId: managed.ownershipId, decision: "rejected" });
  await db.query(`UPDATE properties SET occupancy_status = 'archived' WHERE id = $1`, [managed.id]);
  await desk("check_ownership", { ownershipId: managed.ownershipId, decision: "verified" });
  expect(await seen()).toBe(0);
});
