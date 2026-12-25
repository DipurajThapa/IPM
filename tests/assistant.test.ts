import { addPhoto } from "./photo";
import type Anthropic from "@anthropic-ai/sdk";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDbClient, runMigrations, type DbClient } from "@/db/client";
import { OWNER_FAQS, RENTER_FAQS } from "@/content/faqs";
import { answerVisitor } from "@/lib/assistant/answer";
import { readNeeds, TOPICS } from "@/lib/assistant/basic";
import { PASS_ON, type Send } from "@/lib/assistant/claude";
import { acceptInvitation, createPersonAndInvitation } from "@/lib/auth";
import { createComplex, createPropertyDraft } from "@/lib/properties";
import { createListingDraft, publishListing } from "@/lib/rentals";
import { freeVisitTimes, getVisit } from "@/lib/visits";

const correlationId = "assistant-test";
let db: DbClient;

/** Plays a script in place of the real service, and keeps what it was sent. */
function script(...turns: (Partial<Anthropic.Message> | Error)[]) {
  const sent: Anthropic.MessageCreateParamsNonStreaming[] = [];
  const send: Send = async (params) => {
    sent.push(structuredClone(params));
    const turn = turns.shift() ?? new Error("nothing left in the script");
    if (turn instanceof Error) throw turn;
    return turn as Anthropic.Message;
  };
  return { send, sent };
}
const say = (text: string) => ({ stop_reason: "end_turn", content: [{ type: "text", text }] }) as unknown as Partial<Anthropic.Message>;
const use = (name: string, input: object) => ({ stop_reason: "tool_use", content: [{ type: "tool_use", id: `t-${name}`, name, input }] }) as unknown as Partial<Anthropic.Message>;
const ask = (text: string, send: Send | null, id = correlationId) => answerVisitor(db, [{ role: "user", text }], { correlationId: id, send });
const leads = async (phone: string) => (await db.query<{ intent: string; source: string; status: string; notes: string; needs_json: object }>(`SELECT intent, source, status, notes, needs_json FROM leads WHERE phone = $1`, [phone])).rows;
const resultOf = (sent: Anthropic.MessageCreateParamsNonStreaming[], call: number) => JSON.stringify(sent[call].messages.at(-1)?.content);

beforeAll(async () => {
  db = await createDbClient({ dataDir: "memory://" });
  await runMigrations(db);
  const invite = await createPersonAndInvitation(db, { fullName: "Staff", email: "staff@example.test", role: "admin", scopeType: "global", correlationId });
  const { accountId: actorAccountId } = await acceptInvitation(db, { rawToken: invite.rawToken, password: "Assistant-test-1", correlationId });
  const { complexId } = await createComplex(db, { name: "Diamond Park", locality: "Joka", addressLine: "Joka", actorAccountId, correlationId });
  for (const [slug, bhk, rent, live] of [["two-bed", 2, 2_200_000, true], ["three-bed", 3, 3_500_000, true], ["hidden-draft", 2, 1_000_000, false]] as const) {
    const { propertyId } = await createPropertyDraft(db, { complexId, privateUnitRef: `Z-${slug}`, bhk, actorAccountId, correlationId });
    await db.query(`UPDATE properties SET readiness_status = 'ready', occupancy_status = 'ready' WHERE id = $1`, [propertyId]);
    const { listingId } = await createListingDraft(db, { propertyId, publicSlug: slug, headline: "Airy home", description: "Morning light and a balcony.", monthlyRentPaise: rent, securityDepositPaise: rent * 2, availableFrom: "2026-01-01", actorAccountId, correlationId });
    await db.query(`INSERT INTO management_agreements (property_id, owner_person_id, service_scope, fee_type, fee_value, status, effective_from) SELECT $1, person_id, 'full_management', 'percentage', 8, 'active', NOW() FROM accounts WHERE id = $2`, [propertyId, actorAccountId]);
    await db.query(`UPDATE listings SET sent_to_owner_at = NOW(), owner_decision = 'approved' WHERE id = $1`, [listingId]);
    if (live) {
      await addPhoto(db, listingId);
      await publishListing(db, { listingId, actorAccountId, correlationId });
    }
  }
});
afterAll(() => db.close());

describe("assistant without the AI service", () => {
  it("reads everyday words", () => {
    expect(readNeeds(["2 bhk under 22k at diamond park"])).toEqual({ bhk: 2, maxRentInr: 22_000, place: "Diamond Park" });
    expect(readNeeds(["3BHK ₹35,000 semi furnished", "make it 1.2 lakh"])).toEqual({ bhk: 3, maxRentInr: 120_000, furnishing: "semi_furnished" });
    expect(readNeeds(["call me on +91 90000 12345 or 9000012345"])).toEqual({});
  });
  it("points every topic at a real answer", () => {
    const known = [...OWNER_FAQS, ...RENTER_FAQS].map((f) => f.q);
    for (const [, q] of TOPICS) expect(known).toContain(q);
  });
  it("offers only published flats, and says when nothing matches", async () => {
    const match = await ask("2 bhk up to 25k", null);
    expect(match.flats.map((f) => [f.slug, f.exact])).toEqual([["two-bed", true]]);
    const near = await ask("2 bhk up to 12k", null);
    expect(near.flats[0]).toMatchObject({ slug: "two-bed", exact: false });
    expect(near.passOn).toBe(true);
    expect(JSON.stringify([match, near])).not.toMatch(/hidden-draft|Z-/);
  });
  it("answers known questions and hands over the rest", async () => {
    expect((await ask("Which documents will I need?", null)).reply).toContain("photo ID");
    expect((await ask("What is your management fee?", null)).reply).toContain("in writing");
    expect(await ask("Who won the cricket?", null)).toMatchObject({ reply: PASS_ON, passOn: true, flats: [] });
  });
});

describe("assistant with a scripted AI service", () => {
  it("searches, books one visit and keeps the private link away from the model", async () => {
    const [first] = await freeVisitTimes(db, "two-bed");
    const at = new Date(new Date(first).getTime() + 5.5 * 3_600_000).toISOString();
    const booking = { slug: "two-bed", date: at.slice(0, 10), time: at.slice(11, 16), full_name: "Mita Das", phone: "+91 90000 33333", agreed: true };
    const { send, sent } = script(use("search_flats", { bhk: 2, maxRentInr: 25_000 }), use("book_visit", booking), say("Your visit is booked."));
    const answer = await ask("Book it", send);
    expect(answer.reply).toBe("Your visit is booked.");
    expect(answer.flats).toHaveLength(1);
    expect((await getVisit(db, answer.visit!.manageToken)).startAt).toBe(new Date(first).toISOString());
    expect(JSON.stringify(sent)).not.toContain(answer.visit!.manageToken);
    expect(await leads(booking.phone)).toMatchObject([{ status: "contact_scheduled", source: "website_assistant" }]);

    const clash = script(use("book_visit", { ...booking, full_name: "Other One", phone: "+91 90000 44444" }), say("That hour has gone."));
    expect((await ask("Same hour please", clash.send)).visit).toBeNull();
    expect(resultOf(clash.sent, 1)).toContain("Someone has just taken that time");
  });
  it("saves one enquiry for one person, and none without their yes", async () => {
    const who = { full_name: "Nil Roy", phone: "+91 90000 55555" };
    const no = script(use("save_enquiry", { ...who, agreed: false }), say("May Ibhan keep your details?"));
    await ask("save me", no.send);
    expect(await leads(who.phone)).toHaveLength(0);
    await ask("yes", script(use("save_enquiry", { ...who, bhk: 2, agreed: true }), say("Saved.")).send, "a");
    await ask("budget 20k from March", script(use("save_enquiry", { ...who, maxRentInr: 20_000, moveIn: "March", agreed: true }), say("Saved.")).send, "b");
    expect(await leads(who.phone)).toMatchObject([{ status: "qualified", needs_json: { bhk: 2, maxRentInr: 20_000, moveIn: "March" } }]);
  });
  it("passes an owner to a person once, with both questions", async () => {
    const who = { full_name: "Owner Rao", phone: "+91 90000 66666", about: "owner", agreed: true };
    await ask("q", script(use("hand_to_person", { ...who, question: "Can you manage my flat?" }), say("Done.")).send, "c");
    await ask("q", script(use("hand_to_person", { ...who, question: "Do you handle NRI tax?" }), say("Done.")).send, "d");
    const [lead, ...more] = await leads(who.phone);
    expect(more).toHaveLength(0);
    expect(lead).toMatchObject({ intent: "owner_management" });
    expect(lead.notes).toMatch(/manage my flat[\s\S]*NRI tax/);
  });
  it("hands over on a refusal, a cut-off answer, an endless loop and an outage", async () => {
    for (const stop_reason of ["refusal", "max_tokens"]) {
      const { send } = script({ stop_reason, content: [{ type: "tool_use", id: "x", name: "save_enquiry", input: { full_name: "Bad", phone: "+91 90000 77777", agreed: true } }] } as unknown as Partial<Anthropic.Message>);
      expect(await ask("hm", send)).toMatchObject({ reply: PASS_ON, passOn: true, saved: false });
    }
    const loop = script(...Array.from({ length: 20 }, () => use("search_flats", {})));
    expect(await ask("hm", loop.send)).toMatchObject({ passOn: true });
    expect(loop.sent.length).toBeLessThan(10);
    expect((await ask("2 bhk", script(new Error("down")).send)).flats[0].slug).toBe("two-bed");
    expect(await leads("+91 90000 77777")).toHaveLength(0);
  });
  it("tells the model when a flat is not on the site", async () => {
    const { send, sent } = script(use("flat_details", { slug: "hidden-draft" }), say("It is not free."));
    expect((await ask("tell me", send)).flats).toEqual([]);
    expect(resultOf(sent, 1)).toContain("no longer free");
  });
});
