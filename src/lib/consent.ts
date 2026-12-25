import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";
import { generateOpaqueToken } from "@/lib/auth";
import { OFFERS_WORDING } from "@/config/consent";
import { phoneKey, recordInterest, type LeadSource } from "@/lib/leads";
import { queueMatches } from "@/lib/notices";
import type { StaffActor } from "@/lib/owner-onboarding";
import type { RenterNeeds } from "@/lib/renter-needs";

/** The same key the database builds from a lead: the email, or else the last ten digits of the phone. */
export const contactKey = (email?: string | null, phone?: string | null) => email?.trim().toLowerCase() || phoneKey(phone);

async function record(db: DbClient, row: { key: string; leadId: string; action: "given" | "withdrawn"; wording: string; source: string }): Promise<void> {
  await db.query(
    `INSERT INTO consent_records (contact_key, lead_id, purpose, action, wording, source, stop_token) VALUES ($1, $2, 'matching_flats', $3, $4, $5, $6)`,
    [row.key, row.leadId, row.action, row.wording, row.source, row.action === "given" ? generateOpaqueToken() : null]
  );
}

/** Every phone and email this enquiry holds or ever said yes with. */
async function leadKeys(db: DbClient, leadId: string): Promise<string[]> {
  const lead = (await db.query<{ email: string | null; phone: string | null }>(`SELECT email, phone FROM leads WHERE id = $1`, [leadId])).rows[0];
  const given = await db.query<{ contact_key: string }>(`SELECT DISTINCT contact_key FROM consent_records WHERE lead_id = $1`, [leadId]);
  const keys = [lead?.email?.trim().toLowerCase(), phoneKey(lead?.phone), ...given.rows.map((r) => r.contact_key)];
  return [...new Set(keys.filter((key): key is string => Boolean(key)))];
}

/**
 * A no covers every phone and email this enquiry ever said yes with, and the ones on it now.
 * A form can give an email while the enquiry holds only the phone, so one key is not enough.
 */
async function withdrawAll(db: DbClient, row: { leadId: string; wording: string; source: string }): Promise<void> {
  for (const key of await leadKeys(db, row.leadId)) await record(db, { ...row, key, action: "withdrawn" });
}

/**
 * The enquiry that first said no, when the latest answer for any of these phones or emails is still no.
 * Its contacts were on file before the stop, so they are the ones staff can trust.
 */
async function stoppedBy(db: DbClient, keys: (string | null | undefined)[]): Promise<string | null> {
  const res = await db.query<{ lead_id: string }>(
    `SELECT lead_id FROM consent_records WHERE purpose = 'matching_flats' AND action = 'withdrawn' AND lead_id IS NOT NULL AND contact_key IN
       (SELECT contact_key FROM (SELECT DISTINCT ON (contact_key) contact_key, action FROM consent_records
          WHERE purpose = 'matching_flats' AND contact_key = ANY($1::text[]) ORDER BY contact_key, seq DESC) latest WHERE action = 'withdrawn')
     ORDER BY seq LIMIT 1`,
    [keys.filter(Boolean)]
  );
  return res.rows[0]?.lead_id ?? null;
}

/** Puts them on the staff call list with only the contact messages go to, so the yes can only come from whoever holds it. */
async function askAgain(db: DbClient, leadId: string): Promise<void> {
  await db.query(
    `INSERT INTO follow_ups (reason, ref_id, full_name, phone, email) SELECT 'asked_again', id, full_name, CASE WHEN email IS NULL THEN phone END, email FROM leads WHERE id = $1
     ON CONFLICT (reason, ref_id) DO UPDATE SET full_name = EXCLUDED.full_name, phone = EXCLUDED.phone, email = EXCLUDED.email, done_at = NULL, outcome = NULL, due_on = (NOW() AT TIME ZONE 'Asia/Kolkata')::date`,
    [leadId]
  );
}

/** Someone ticked the box on a form. Their enquiry is made or added to, and the yes is written down in the words they saw. */
export async function askForOffers(
  db: DbClient,
  input: { fullName: string; email?: string | null; phone?: string | null; needs?: RenterNeeds; source: LeadSource; correlationId: string }
): Promise<void> {
  const key = contactKey(input.email, input.phone);
  if (!key) return;
  const { leadId } = await recordInterest(db, { ...input, idempotencyKey: `offers:${generateOpaqueToken()}`, consentGiven: true });
  // Anyone can type another person's email, so a public form never undoes a no. Staff call and switch it back on.
  // The message would go to the contacts on the enquiry, so those are checked as well as the ones typed.
  const stopped = await stoppedBy(db, [input.email?.trim().toLowerCase(), phoneKey(input.phone), ...(await leadKeys(db, leadId))]);
  if (stopped) return askAgain(db, stopped);
  await record(db, { key, leadId, action: "given", wording: OFFERS_WORDING, source: input.source });
}

/** Staff heard it on the phone, either way. */
export async function setOffersByStaff(db: DbClient, actor: StaffActor, input: { leadId: string; wanted: boolean }): Promise<void> {
  const lead = (await db.query<{ email: string | null; phone: string | null }>(`SELECT email, phone FROM leads WHERE id = $1`, [input.leadId])).rows[0];
  const key = lead && contactKey(lead.email, lead.phone);
  if (!key) throw new Error("NOT_OPEN");
  // Another enquiry can carry a stopped email beside a stranger's number. Only the one that stopped is switched back on.
  const stopped = input.wanted ? await stoppedBy(db, await leadKeys(db, input.leadId)) : null;
  if (stopped && stopped !== input.leadId) throw new Error("STOPPED_ON_OTHER_ENQUIRY");
  if (input.wanted) await record(db, { key, leadId: input.leadId, action: "given", wording: "Asked staff to be told about other flats.", source: "manual" });
  else await withdrawAll(db, { leadId: input.leadId, wording: "Asked staff to stop.", source: "manual" });
  // Takes any unsent message off the staff list at once.
  await queueMatches(db);
  await recordAudit(db, { actorAccountId: actor.accountId, actorRole: "admin", entityType: "lead", entityId: input.leadId, action: input.wanted ? "lead.offers_on" : "lead.offers_off", correlationId: actor.correlationId });
}

/** The private link in every message. Stops offers to that enquiry's phone and email. Saying stop twice changes nothing. */
export async function stopOffers(db: DbClient, token: string): Promise<void> {
  const row = (await db.query<{ lead_id: string }>(`SELECT lead_id FROM consent_records WHERE stop_token = $1`, [token])).rows[0];
  if (!row) throw new Error("STOP_LINK_UNKNOWN");
  await withdrawAll(db, { leadId: row.lead_id, wording: "Used the stop link.", source: "stop_link" });
  // Takes any unsent message off the staff list at once.
  await queueMatches(db);
}
