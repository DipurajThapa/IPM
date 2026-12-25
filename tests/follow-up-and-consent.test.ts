import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createDbClient, runMigrations, type DbClient } from "@/db/client";
import { acceptInvitation, createPersonAndInvitation } from "@/lib/auth";
import { askForOffers, setOffersByStaff, stopOffers } from "@/lib/consent";
import { closeFollowUp, dueFollowUps, queueFollowUps } from "@/lib/follow-up";
import { waitingMessages } from "@/lib/messages";
import { queueMatches, queueTurnNotices } from "@/lib/notices";
import { eraseContact, purgeErasedFiles, searchContacts } from "@/lib/people-records";
import { submitEnquiry } from "@/lib/leads";
import { LocalVaultAdapter, uploadPrivateDocument } from "@/lib/vault";

const correlationId = "follow-up";
let db: DbClient;
let staff: { accountId: string; correlationId: string };

const flatOnSite = async () => {
  const id = async (sql: string, params: unknown[] = []) => (await db.query<{ id: string }>(`${sql} RETURNING id`, params)).rows[0].id;
  const complex = await id(`INSERT INTO complexes (name, locality, address_line) VALUES ('Test Court', 'Joka', 'Joka, Kolkata')`);
  const property = await id(`INSERT INTO properties (complex_id, private_unit_ref, bhk, furnishing, readiness_status, occupancy_status) VALUES ($1, 'T-1', 2, 'unfurnished', 'ready', 'ready')`, [complex]);
  return id(`INSERT INTO listings (property_id, headline, description, public_slug, publication_state, monthly_rent_paise, security_deposit_paise, available_from)
    VALUES ($1, 'Two rooms in Joka', 'A flat for the test.', 'test-court-2', 'published', 2000000, 4000000, CURRENT_DATE)`, [property]);
};

beforeAll(async () => {
  db = await createDbClient({ dataDir: "memory://" });
  await runMigrations(db);
  const invite = await createPersonAndInvitation(db, { fullName: "Staff One", email: "staff@example.test", role: "admin", scopeType: "global", correlationId });
  staff = { ...(await acceptInvitation(db, { rawToken: invite.rawToken, password: "Follow-up-pass-1", correlationId })), correlationId };
});
afterAll(() => db.close());

it("writes about a fitting flat only after a yes, and stops at once on the stop link", async () => {
  await flatOnSite();
  await askForOffers(db, { fullName: "Asha Rao", phone: "9000000001", needs: { bhk: 2, maxRentInr: 25000 }, source: "website_tenant", correlationId });
  await askForOffers(db, { fullName: "Low Budget", phone: "9000000002", needs: { maxRentInr: 10000 }, source: "website_tenant", correlationId });
  await queueMatches(db);
  await queueMatches(db);
  const sent = await waitingMessages(db);
  expect(sent.map((m) => m.full_name)).toEqual(["Asha Rao"]);
  await stopOffers(db, sent[0].body.match(/\/stop#(\S+)/)![1]);
  expect(await waitingMessages(db)).toEqual([]);
  await queueMatches(db);
  await queueTurnNotices(db);
  expect(await waitingMessages(db)).toEqual([]);
});

it("brings a quiet enquiry back for a call, again after no answer", async () => {
  await db.query(`UPDATE leads SET updated_at = NOW() - INTERVAL '8 days' WHERE full_name = 'Low Budget'`);
  await queueFollowUps(db);
  await queueFollowUps(db);
  const due = await dueFollowUps(db);
  expect(due.map((f) => [f.reason, f.full_name])).toEqual([["quiet_enquiry", "Low Budget"]]);
  await closeFollowUp(db, staff, { followUpId: due[0].id, outcome: "no_answer" });
  expect(await dueFollowUps(db)).toEqual([]);
});

it("erases one person from every record and leaves the other on the same phone", async () => {
  await askForOffers(db, { fullName: "Meena Rao", phone: "9000000001", source: "website_tenant", correlationId });
  const asha = (await searchContacts(db, "Asha"))[0];
  await eraseContact(db, staff, { kind: asha.kind, recordId: asha.id });
  expect(await searchContacts(db, "Asha")).toEqual([]);
  expect((await searchContacts(db, "9000000001")).map((r) => r.full_name)).toEqual(["Meena Rao"]);
  const staffRecord = (await searchContacts(db, "Staff One"))[0];
  await expect(eraseContact(db, staff, { kind: "person", recordId: staffRecord.id })).rejects.toThrow("PERSON_STILL_ACTIVE");
});

it("stops messages to an email given on a form when staff stop the enquiry that holds only a phone", async () => {
  const { leadId } = await submitEnquiry(db, { idempotencyKey: "phone-only-1", source: "manual", intent: "tenant_enquiry", fullName: "Ravi Sen", phone: "9000000007", consentGiven: true, correlationId });
  await askForOffers(db, { fullName: "Ravi Sen", phone: "9000000007", email: "ravi@example.test", source: "website_tenant", correlationId });
  await queueMatches(db);
  expect((await waitingMessages(db)).some((m) => m.body.includes("Hello Ravi Sen"))).toBe(true);
  // Even a no recorded against the phone alone blocks the message written for the email.
  await db.query(`INSERT INTO consent_records (contact_key, lead_id, purpose, action, wording, source) VALUES ('9000000007', $1, 'matching_flats', 'withdrawn', 'Test', 'manual')`, [leadId]);
  await queueMatches(db);
  expect((await waitingMessages(db)).some((m) => m.body.includes("Hello Ravi Sen"))).toBe(false);
  await setOffersByStaff(db, staff, { leadId, wanted: false });
  await queueMatches(db);
  expect((await waitingMessages(db)).some((m) => m.body.includes("Hello Ravi Sen"))).toBe(false);
});

it("leaves no copy of an erased person in the send queue or the file store", async () => {
  const vault = new LocalVaultAdapter(mkdtempSync(join(tmpdir(), "ipm-erase-")));
  const { leadId } = await submitEnquiry(db, { idempotencyKey: "erase-me-1", source: "manual", intent: "tenant_enquiry", fullName: "Tara Das", phone: "9000000008", consentGiven: true, correlationId });
  const person = (await db.query<{ id: string }>(`INSERT INTO persons (full_name, phone) VALUES ('Tara Das', '9000000008') RETURNING id`)).rows[0].id;
  const listing = (await db.query<{ id: string; property_id: string }>(`SELECT id, property_id FROM listings LIMIT 1`)).rows[0];
  const application = (await db.query<{ id: string }>(`INSERT INTO applications (listing_id, property_id, applicant_person_id, status, proposed_rent_paise, proposed_move_in, consent_given)
    VALUES ($1, $2, $3, 'rejected', 100, CURRENT_DATE, TRUE) RETURNING id`, [listing.id, listing.property_id, person])).rows[0].id;
  const paper = await uploadPrivateDocument(db, vault, { classification: "verification_evidence", ownerEntityType: "application", ownerEntityId: application, originalFilename: "tara-id.pdf", mimeType: "application/pdf", bytes: Buffer.from("id"), uploadedByAccountId: null, correlationId });
  await askForOffers(db, { fullName: "Tara Das", phone: "9000000008", source: "website_tenant", correlationId });
  await queueMatches(db);
  await eraseContact(db, staff, { kind: "enquiry", recordId: leadId });
  const queued = await db.query(`SELECT 1 FROM outbox_events WHERE payload_json::text LIKE '%9000000008%' OR payload_json::text LIKE '%Tara%' OR idempotency_key LIKE '%9000000008%'
    UNION ALL SELECT 1 FROM communications WHERE idempotency_key LIKE '%9000000008%'`);
  expect(queued.rows).toEqual([]);
  const kept = await uploadPrivateDocument(db, vault, { classification: "verification_evidence", ownerEntityType: "application", ownerEntityId: application, originalFilename: "erase-pending", mimeType: "application/pdf", bytes: Buffer.from("keep"), uploadedByAccountId: null, correlationId });
  await purgeErasedFiles(db, vault);
  await expect(vault.get(kept.storageKey)).resolves.toBeDefined();
  await expect(vault.get(paper.storageKey)).rejects.toThrow();
});
