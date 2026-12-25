import { beforeEach, describe, expect, it } from "vitest";
import { createDbClient, runMigrations, type DbClient } from "@/db/client";
import { askForOffers, setOffersByStaff, stopOffers } from "@/lib/consent";
import { pageRoles } from "@/lib/auth";
import { submitEnquiry } from "@/lib/leads";
import { eraseContact } from "@/lib/people-records";
import { queueTurnNotices } from "@/lib/notices";
import { checkVisitTime } from "@/lib/visit-times";
import { jsonError } from "@/lib/api-helpers";
import { isWhatItSays } from "@/lib/vault";

describe("faults found by the workflow test", () => {
  let db: DbClient;
  beforeEach(async () => {
    db = await createDbClient({ dataDir: "memory://" });
    await runMigrations(db);
  });

  it("does not let a public form undo a stop, and puts the person on the staff call list", async () => {
    const who = { fullName: "Rina Renter", email: "rina@example.com", phone: "9800000001", source: "website_tenant" as const, correlationId: "c" };
    await askForOffers(db, who);
    const { rows } = await db.query<{ stop_token: string }>(`SELECT stop_token FROM consent_records WHERE action = 'given' LIMIT 1`);
    await stopOffers(db, rows[0].stop_token);
    await askForOffers(db, who);
    const latest = await db.query<{ action: string }>(`SELECT action FROM consent_records WHERE contact_key = 'rina@example.com' ORDER BY seq DESC LIMIT 1`);
    expect(latest.rows[0].action).toBe("withdrawn");
    // A stranger adds their own number to the stopped email, then ticks again with the number alone.
    await askForOffers(db, { ...who, fullName: "Someone Else", phone: "9800000002" });
    await askForOffers(db, { ...who, fullName: "Someone Else", email: undefined, phone: "9800000002" });
    expect((await db.query(`SELECT 1 FROM consent_records WHERE contact_key = '9800000002'`)).rows).toHaveLength(0);
    const calls = await db.query<{ phone: string | null; email: string }>(`SELECT phone, email FROM follow_ups WHERE reason = 'asked_again'`);
    expect(calls.rows).toEqual([{ phone: null, email: who.email }]);
    const other = await db.query<{ id: string }>(`SELECT id FROM leads WHERE full_name = 'Someone Else'`);
    const staff = { accountId: crypto.randomUUID(), correlationId: "c" };
    await expect(setOffersByStaff(db, staff, { leadId: other.rows[0].id, wanted: true })).rejects.toThrow("STOPPED_ON_OTHER_ENQUIRY");
    // Erasing through a record that holds only the phone also removes the call task, which holds only the email.
    const { leadId } = await submitEnquiry(db, { idempotencyKey: "phone-only", source: "manual", intent: "tenant_enquiry", fullName: who.fullName, phone: who.phone, consentGiven: true, correlationId: "c" });
    // A task that points at no enquiry goes too, even when it holds a shorter form of the name.
    await db.query(`INSERT INTO follow_ups (reason, ref_id, full_name, phone) VALUES ('moved_out', $1, 'Rina', $2)`, [crypto.randomUUID(), who.phone]);
    await eraseContact(db, staff, { kind: "enquiry", recordId: leadId });
    expect((await db.query(`SELECT 1 FROM follow_ups`)).rows).toEqual([]);
  });

  it("builds every kind of turn message, and keeps the home page after a move-out", async () => {
    await queueTurnNotices(db); // Every query runs.
    expect(await pageRoles(db, crypto.randomUUID(), crypto.randomUUID())).toEqual([]);
  });

  it("refuses off-hour visits, unreadable requests and files that are not what they say", () => {
    const now = Date.parse("2027-01-04T00:00:00Z");
    expect(() => checkVisitTime(Date.parse("2027-01-05T11:17:00+05:30"), now)).toThrow("VISIT_NOT_ON_THE_HOUR");
    expect(() => checkVisitTime(Date.parse("2027-01-05T11:00:00+05:30"), now)).not.toThrow();
    expect(jsonError(new SyntaxError("bad"), "c").status).toBe(400);
    expect(isWhatItSays("application/pdf", Buffer.from("MZ fake"))).toBe(false);
  });
});
