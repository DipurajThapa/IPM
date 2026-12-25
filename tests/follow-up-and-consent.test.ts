import { afterAll, beforeAll, expect, it } from "vitest";
import { createDbClient, runMigrations, type DbClient } from "@/db/client";
import { acceptInvitation, createPersonAndInvitation } from "@/lib/auth";
import { askForOffers, stopOffers } from "@/lib/consent";
import { closeFollowUp, dueFollowUps, queueFollowUps } from "@/lib/follow-up";
import { waitingMessages } from "@/lib/messages";
import { queueMatches, queueTurnNotices } from "@/lib/notices";
import { eraseContact, searchContacts } from "@/lib/people-records";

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
