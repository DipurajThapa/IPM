import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createDbClient, runMigrations, type DbClient } from "@/db/client";
import { acceptInvitation, authenticateWithPassword, createPersonAndInvitation } from "@/lib/auth";
import { recordInterest } from "@/lib/leads";
import { clientAddress } from "@/lib/rate-limit";

const correlationId = "safety";
const PASSWORD = "Safety-test-pass-1";
const email = "safe@example.test";
let db: DbClient;

beforeAll(async () => {
  db = await createDbClient({ dataDir: "memory://" });
  await runMigrations(db);
  const invite = await createPersonAndInvitation(db, { fullName: "Safe Owner", email, role: "owner", scopeType: "global", correlationId });
  await acceptInvitation(db, { rawToken: invite.rawToken, password: PASSWORD, correlationId });
});
afterAll(() => db.close());
afterEach(() => { delete process.env.CLIENT_ADDRESS_HEADER; });

describe("what a stranger can do through the public forms", () => {
  it("cannot replace anything on another person's enquiry", async () => {
    const base = { source: "website_tenant" as const, fullName: "Real Renter", phone: "+91 90000 88888", consentGiven: true, correlationId };
    const first = await recordInterest(db, { ...base, idempotencyKey: "safety-1", notes: "Ground floor please", needs: { bhk: 2, maxRentInr: 20_000 } });
    const again = { ...base, idempotencyKey: "safety-2", email: "stranger@example.test", needs: { bhk: 3, moveIn: "March" } };
    for (let i = 0; i < 2; i++) expect(await recordInterest(db, again)).toEqual({ leadId: first.leadId, joined: true });
    const held = async (id: string) => (await db.query<{ email: string | null; needs_json: object; notes: string }>(`SELECT email, needs_json, notes FROM leads WHERE id = $1`, [id])).rows[0];
    const lead = await held(first.leadId);
    expect(lead.email).toBeNull();
    expect(lead.needs_json).toEqual({ bhk: 2, maxRentInr: 20_000, moveIn: "March" });
    expect(lead.notes.split("\n")).toEqual(["Ground floor please", "Later asked for: 3 BHK.", "Also gave the email stranger@example.test. Check it with them first."]);

    await db.query(`UPDATE leads SET notes = notes || REPEAT('x', 3900) WHERE id = $1`, [first.leadId]);
    const next = await recordInterest(db, { ...base, idempotencyKey: "safety-3", notes: "Please call me ".repeat(5) });
    expect(next.joined).toBe(false);
    expect((await held(first.leadId)).notes).toContain("Ground floor please");
  });

  it("keeps a second name on a shared phone, and records no permission nobody gave", async () => {
    const who = { source: "website_tenant" as const, phone: "+91 90000 55555", consentGiven: true, correlationId };
    const ravi = await recordInterest(db, { ...who, fullName: "Ravi Sharma", idempotencyKey: "shared-1" });
    const meena = await recordInterest(db, { ...who, fullName: "Meena", idempotencyKey: "shared-2" });
    expect(meena.leadId).not.toBe(ravi.leadId);
    // Nothing of hers goes to the CRM, which would write it over his record.
    const queued = async (id: string) => (await db.query(`SELECT 1 FROM outbox_events WHERE entity_id = $1`, [id])).rows.length;
    expect([await queued(ravi.leadId), await queued(meena.leadId)]).toEqual([1, 0]);
    expect(await recordInterest(db, { ...who, fullName: "ravi", idempotencyKey: "shared-3" })).toEqual({ leadId: ravi.leadId, joined: true });
    await expect(recordInterest(db, { ...who, fullName: "Ravi", consentGiven: false, idempotencyKey: "shared-4" })).rejects.toThrow("CONSENT_REQUIRED");
  });

  it("cannot lock the owner out from elsewhere, and is stopped even when guessing all at once", async () => {
    const login = (password: string, ipAddress: string) => authenticateWithPassword(db, { email, password, ipAddress, correlationId });
    const tries = await Promise.allSettled(Array.from({ length: 14 }, () => login("wrong-password", "203.0.113.9")));
    const reasons = tries.map((t) => (t.status === "rejected" ? (t.reason as Error).message : "in"));
    expect(reasons.filter((r) => r === "INVALID_CREDENTIALS")).toHaveLength(10);
    expect(reasons.filter((r) => r === "TOO_MANY_ATTEMPTS")).toHaveLength(4);
    await expect(login(PASSWORD, "203.0.113.9")).rejects.toThrow("TOO_MANY_ATTEMPTS");
    for (let i = 0; i < 12; i++) await login(PASSWORD, "198.51.100.7");
  }, 30_000);

  it("cannot choose the address the limits count", () => {
    const req = new Request("http://localhost", { headers: { "x-forwarded-for": "1.1.1.1, 203.0.113.9", "fly-client-ip": "198.51.100.7" } });
    expect(clientAddress(req)).toBe("203.0.113.9");
    process.env.CLIENT_ADDRESS_HEADER = "fly-client-ip";
    expect(clientAddress(req)).toBe("198.51.100.7");
  });
});
