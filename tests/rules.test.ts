import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDbClient, runMigrations, type DbClient } from "@/db/client";
import { acceptInvitation, createPersonAndInvitation } from "@/lib/auth";
import { calendarDay } from "@/lib/dates";
import { loadOwnerFlats } from "@/lib/flats";
import { findPrivateDetail } from "@/lib/listing-privacy";
import { prepareOwnerOffer, type OfferInput } from "@/lib/owner-onboarding";
import { verifyOwnership } from "@/lib/properties";
import { rentForMonth } from "@/lib/rent";

const correlationId = "rules";
const PASSWORD = "Rules-test-pass-1";
let db: DbClient;
let staff: { accountId: string; correlationId: string };

beforeAll(async () => {
  db = await createDbClient({ dataDir: "memory://" });
  await runMigrations(db);
  const invite = await createPersonAndInvitation(db, { fullName: "Staff One", email: "staff@example.test", role: "admin", scopeType: "global", correlationId });
  staff = { ...(await acceptInvitation(db, { rawToken: invite.rawToken, password: PASSWORD, correlationId })), correlationId };
});
afterAll(() => db.close());

const offer = (unit: string, more: Partial<OfferInput> & { tower?: string; complexId?: string } = {}) => {
  const { tower, complexId, ...rest } = more;
  return prepareOwnerOffer(db, staff, {
    fullName: "Rina Sen", email: "rina@example.test", serviceScope: "full_management", visitFrequency: "monthly", feeType: "percentage", feeValue: 7.5, placementFeePaise: 0,
    flat: { complexId, newComplex: complexId ? undefined : "Rule Towers", newComplexAddress: "Joka, Kolkata", unit, blockTower: tower, bhk: 2, furnishing: "unfurnished" }, ...rest,
  });
};

describe("rent for a month", () => {
  const terms = { start: "2026-01-16", end: "2027-01-15", rentPaise: 3_100_000, dueDay: 5, changes: [] };
  it("is by the day in a part month, and full in between", () => {
    expect(rentForMonth(terms, "2026-01")).toEqual({ amountPaise: 1_600_000, dueDate: "2026-01-16" });
    expect(rentForMonth(terms, "2026-02")).toEqual({ amountPaise: 3_100_000, dueDate: "2026-02-05" });
    expect(rentForMonth(terms, "2027-01")).toEqual({ amountPaise: 1_500_000, dueDate: "2027-01-05" });
    expect(() => rentForMonth(terms, "2027-02")).toThrow("MONTH_OUTSIDE_TENANCY");
  });
  it("changes on the renewal's first day, not before", () => {
    const renewed = { ...terms, end: "2028-01-15", changes: [{ from: "2027-01-16", rentPaise: 6_200_000 }] };
    expect(rentForMonth(renewed, "2026-12").amountPaise).toBe(3_100_000);
    expect(rentForMonth(renewed, "2027-01").amountPaise).toBe(1_500_000 + 3_200_000);
    expect(rentForMonth(renewed, "2027-02").amountPaise).toBe(6_200_000);
  });
});

it("refuses a date that does not exist", () => {
  expect(calendarDay.safeParse("2026-02-28").success).toBe(true);
  expect(calendarDay.safeParse("2026-02-31").success).toBe(false);
});

it("keeps short unit numbers out of a listing, and lets the size through", () => {
  const found = (text: string, unit: string) => findPrivateDetail(text, { unit, complexName: "Rule Towers", ownerNames: [] });
  for (const [text, unit] of [["See flat 12 today", "12"], ["Unit 7B is free", "7B"], ["Come to #7", "7"], ["Flat A, first floor", "A"]]) expect(found(text, unit)).toBe("UNIT_NUMBER_IN_TEXT");
  for (const [text, unit] of [["A flat 2 BHK for a family", "2"], ["This flat 2 bedrooms", "2"], ["A flat a short walk from the metro", "A"], ["12 minutes to Joka", "12"]]) expect(found(text, unit)).toBeNull();
});

describe("owners with more than one flat", () => {
  it("opens both flats from the newest link, and closes one when its proof is refused", async () => {
    const first = await offer("704", { tower: "Tower C" });
    const { complex_id: complexId } = (await db.query<{ complex_id: string }>(`SELECT complex_id FROM properties WHERE id = $1`, [first.propertyId])).rows[0];
    for (const [unit, tower] of [["c 704", undefined], ["C-704", "C"], ["7-04", "c"]]) await expect(offer(unit!, { tower, complexId })).rejects.toThrow("DUPLICATE_UNIT_IN_COMPLEX");
    await expect(offer("704", { complexId })).rejects.toThrow("TOWER_NEEDED");
    await expect(offer("1")).rejects.toThrow("COMPLEX_ALREADY_SAVED");
    const second = await offer("704", { tower: "D", complexId });

    const owner = await acceptInvitation(db, { rawToken: second.inviteToken!, password: PASSWORD, correlationId });
    const seen = async () => (await loadOwnerFlats(db, owner)).map((f) => f.id).sort();
    expect(await seen()).toEqual([first.propertyId, second.propertyId].sort());

    const claim = await db.query<{ id: string }>(`SELECT id FROM ownerships WHERE property_id = $1`, [second.propertyId]);
    await verifyOwnership(db, { ownershipId: claim.rows[0].id, decision: "rejected", verifierAccountId: staff.accountId, correlationId });
    expect(await seen()).toEqual([first.propertyId]);
    const open = await db.query(`SELECT 1 FROM role_grants WHERE account_id = $1 AND scope_id = $2 AND revoked_at IS NULL`, [owner.accountId, second.propertyId]);
    expect(open.rows).toHaveLength(0);
  });

  it("tells staff when a saved person's details differ, and keeps or replaces them as staff choose", async () => {
    const { rows } = await db.query<{ complex_id: string }>(`SELECT complex_id FROM properties LIMIT 1`);
    const complexId = rows[0].complex_id;
    const name = async () => (await db.query<{ full_name: string; phone: string | null }>(`SELECT full_name, phone FROM persons WHERE email = 'rina@example.test'`)).rows;
    await expect(offer("801", { complexId, tower: "C", fullName: "Rina Roy" })).rejects.toThrow("Rina Sen");
    await offer("801", { complexId, tower: "C", fullName: "Rina Roy", savedDetails: "keep" });
    expect((await name())[0].full_name).toBe("Rina Sen");
    await offer("802", { complexId, tower: "C", fullName: "Rina Roy", phone: "+91 90000 33333", savedDetails: "replace" });
    expect(await name()).toEqual([{ full_name: "Rina Roy", phone: "+91 90000 33333" }]);
  });
});
