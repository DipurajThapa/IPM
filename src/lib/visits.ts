import type { DbClient } from "@/db/client";
import { SITE } from "@/config/site";
import { recordAudit } from "@/lib/audit";
import { generateOpaqueToken, hashToken } from "@/lib/auth";
import { recordInterest, phoneKey, type LeadSource } from "@/lib/leads";
import { withdraw } from "@/lib/notices";
import { queueNotification } from "@/lib/notifications";
import { scheduleAppointment } from "@/lib/rentals";
import { checkVisitTime, VISIT_LENGTH, visitSlots, visitTimeText } from "@/lib/visit-times";

const DAYS_SHOWN = 14;
const DAY = 24 * 60 * 60 * 1000;

interface VisitRow {
  id: string; property_id: string; lead_id: string | null; start_at: string | Date; status: string;
  full_name: string | null; email: string | null; title: string; public_slug: string | null;
}

export interface VisitView { title: string; slug: string | null; startAt: string; status: string }

const VISIT_SQL = `
  SELECT a.id, a.property_id, a.lead_id, a.start_at, a.status, l.full_name, l.email,
         p.bhk || ' BHK at ' || c.name AS title,
         (SELECT v.public_slug FROM listing_public_view v JOIN listings li ON li.id = v.listing_id WHERE li.property_id = p.id LIMIT 1) AS public_slug
  FROM appointments a
  JOIN properties p ON p.id = a.property_id JOIN complexes c ON c.id = p.complex_id
  LEFT JOIN leads l ON l.id = a.lead_id`;

const view = (v: VisitRow): VisitView => ({ title: v.title, slug: v.public_slug, startAt: new Date(v.start_at).toISOString(), status: v.status });

/** Free hours for a flat that is on the site. A paused or rented flat has none. */
export async function freeVisitTimes(db: DbClient, slug: string): Promise<string[]> {
  const flat = await db.query<{ property_id: string }>(
    `SELECT l.property_id FROM listing_public_view v JOIN listings l ON l.id = v.listing_id WHERE v.public_slug = $1`,
    [slug]
  );
  if (!flat.rows[0]) throw new Error("LISTING_NOT_AVAILABLE");
  const now = Date.now();
  const taken = await db.query<{ start_at: string | Date; end_at: string | Date }>(
    `SELECT start_at, end_at FROM appointments WHERE property_id = $1 AND status = 'scheduled' AND end_at > NOW()`,
    [flat.rows[0].property_id]
  );
  const busy = taken.rows.map((t) => [new Date(t.start_at).getTime(), new Date(t.end_at).getTime()]);
  return visitSlots(now, DAYS_SHOWN)
    .filter((s) => !busy.some(([from, to]) => s < to && s + VISIT_LENGTH > from))
    .map((s) => new Date(s).toISOString());
}

/** Writes the message to send. No link goes in it, because the link is a private key we only keep as a hash. */
async function tellRenter(db: DbClient, visit: VisitRow, what: { key: string; subject: string; body: string; correlationId: string }): Promise<void> {
  if (!visit.lead_id) return;
  const ofVisit = `visit:${visit.id}:%`;
  if (what.key === "reminder") {
    const unsent = await db.query(
      `SELECT 1 FROM communications c JOIN notification_deliveries d ON d.communication_id = c.id
       WHERE c.idempotency_key LIKE $1 AND d.status = 'queued' LIMIT 1`, [ofVisit]
    );
    if (unsent.rows[0]) return;
  } else {
    // An older message nobody sent would now give the wrong time.
    await db.query(
      `WITH old AS (
         UPDATE notification_deliveries SET status = 'suppressed'
         WHERE status = 'queued' AND communication_id IN (SELECT id FROM communications WHERE idempotency_key LIKE $1)
         RETURNING communication_id
       )
       UPDATE outbox_events SET status = 'succeeded', processed_at = NOW()
       WHERE event_type = 'notification.send' AND entity_id IN (SELECT communication_id FROM old)`, [ofVisit]
    );
  }
  await queueNotification(db, {
    leadId: visit.lead_id,
    channel: visit.email ? "email" : "whatsapp",
    purpose: "visit",
    templateKey: `visit_${what.key}`,
    subject: what.subject,
    bodyPreview: `Hello ${visit.full_name}. ${what.body} Ibhan, ${SITE.phoneDisplay}`,
    idempotencyKey: `visit:${visit.id}:${what.key}:${new Date(visit.start_at).toISOString()}:${what.correlationId}`,
    correlationId: what.correlationId,
  });
}

export interface BookVisitInput {
  listingId: string; startAt: string; fullName: string; phone?: string; email?: string; source: LeadSource; consentGiven: boolean; correlationId: string;
}

export async function bookVisit(db: DbClient, input: BookVisitInput): Promise<{ appointmentId: string; manageToken: string; visit: VisitView }> {
  const start = new Date(input.startAt).getTime();
  checkVisitTime(start, Date.now());
  if (!input.phone && !input.email) throw new Error("CONTACT_REQUIRED");

  return db.transaction(async (tx) => {
    const flat = await tx.query<{ property_id: string; public_slug: string; title: string }>(
      `SELECT l.property_id, v.public_slug, v.bhk || ' BHK at ' || v.complex_name AS title
       FROM listing_public_view v JOIN listings l ON l.id = v.listing_id WHERE v.listing_id = $1`,
      [input.listingId]
    );
    if (!flat.rows[0]) throw new Error("LISTING_NOT_AVAILABLE");
    const { property_id: propertyId, title } = flat.rows[0];

    const already = await tx.query(
      `SELECT 1 FROM appointments a JOIN leads l ON l.id = a.lead_id
       WHERE a.property_id = $1 AND a.status = 'scheduled' AND a.start_at > NOW()
         AND (($2::text IS NOT NULL AND LOWER(l.email) = LOWER($2)) OR ($3::text IS NOT NULL AND RIGHT(REGEXP_REPLACE(l.phone, '\\D', '', 'g'), 10) = $3)) LIMIT 1`,
      [propertyId, input.email ?? null, phoneKey(input.phone)]
    );
    if (already.rows[0]) throw new Error("VISIT_ALREADY_BOOKED");

    const { appointmentId } = await scheduleAppointment(tx, {
      appointmentType: "viewing",
      propertyId,
      startAt: new Date(start).toISOString(),
      endAt: new Date(start + VISIT_LENGTH).toISOString(),
      correlationId: input.correlationId,
    });
    const { leadId } = await recordInterest(tx, {
      idempotencyKey: `visit:${appointmentId}`,
      source: input.source,
      fullName: input.fullName,
      email: input.email,
      phone: input.phone,
      consentGiven: input.consentGiven,
      notes: `Booked a visit to the ${title} for ${visitTimeText(start)}.`,
      correlationId: input.correlationId,
    });
    const manageToken = generateOpaqueToken();
    await tx.query(`UPDATE appointments SET lead_id = $2, manage_token_hash = $3 WHERE id = $1`, [appointmentId, leadId, hashToken(manageToken)]);
    await tx.query(`UPDATE leads SET status = 'contact_scheduled', updated_at = NOW() WHERE id = $1 AND status IN ('submitted', 'validated', 'qualified')`, [leadId]);

    const visit = (await tx.query<VisitRow>(`${VISIT_SQL} WHERE a.id = $1`, [appointmentId])).rows[0];
    await tellRenter(tx, visit, {
      key: "booked",
      subject: "Your visit is booked",
      body: `Your visit to the ${title} is booked for ${visitTimeText(start)}. We will call you about where to meet.`,
      correlationId: input.correlationId,
    });
    return { appointmentId, manageToken, visit: view(visit) };
  });
}

export type VisitKey = { token: string } | { id: string };

async function findVisit(db: DbClient, key: VisitKey): Promise<VisitRow> {
  const res = "token" in key
    ? await db.query<VisitRow>(`${VISIT_SQL} WHERE a.manage_token_hash = $1`, [hashToken(key.token)])
    : await db.query<VisitRow>(`${VISIT_SQL} WHERE a.id = $1`, [key.id]);
  if (!res.rows[0]) throw new Error("VISIT_NOT_FOUND");
  return res.rows[0];
}

export async function getVisit(db: DbClient, token: string): Promise<VisitView> {
  return view(await findVisit(db, { token }));
}

interface Change { correlationId: string; accountId?: string }

const log = (tx: DbClient, visit: VisitRow, action: string, by: Change) =>
  recordAudit(tx, {
    actorAccountId: by.accountId,
    scopeType: "property",
    scopeId: visit.property_id,
    entityType: "appointment",
    entityId: visit.id,
    action,
    correlationId: by.correlationId,
  });

/** Same visit, new time. The old hour is free for someone else at once. */
export async function moveVisit(db: DbClient, key: VisitKey, startAt: string, by: Change): Promise<VisitView> {
  const start = new Date(startAt).getTime();
  checkVisitTime(start, Date.now());
  return db.transaction(async (tx) => {
    const visit = await findVisit(tx, key);
    if (visit.status !== "scheduled" || new Date(visit.start_at).getTime() < Date.now()) throw new Error("VISIT_CLOSED");
    if (!visit.public_slug && "token" in key) throw new Error("LISTING_NOT_AVAILABLE");
    await tx.query(`SELECT id FROM properties WHERE id = $1 FOR UPDATE`, [visit.property_id]);
    const saved = await tx.query(
      `UPDATE appointments SET start_at = $2::timestamptz, end_at = $3::timestamptz, version = version + 1, updated_at = NOW()
       WHERE id = $1 AND NOT EXISTS (
         SELECT 1 FROM appointments o WHERE o.property_id = $4 AND o.id <> $1 AND o.status = 'scheduled'
           AND o.start_at < $3::timestamptz AND o.end_at > $2::timestamptz) RETURNING id`,
      [visit.id, new Date(start).toISOString(), new Date(start + VISIT_LENGTH).toISOString(), visit.property_id]
    );
    if (!saved.rows[0]) throw new Error("APPOINTMENT_CONFLICT");
    const moved = { ...visit, start_at: new Date(start).toISOString() };
    await log(tx, visit, "appointment.moved", by);
    await tellRenter(tx, moved, {
      key: "moved", subject: "Your visit has moved", correlationId: by.correlationId,
      body: `Your visit to the ${visit.title} is now on ${visitTimeText(start)}.`,
    });
    return view(moved);
  });
}

const OUTCOMES = {
  cancelled: { subject: "Your visit is cancelled", body: (t: string) => `Your visit to the ${t} is cancelled. Book another time on our site or call us.` },
  attended: { subject: "What did you think of the flat?", body: (t: string) => `Thank you for coming to see the ${t}. If you want it, apply on its page. If not, tell us what to look for instead.` },
  missed: { subject: "Shall we find another time?", body: (t: string) => `We missed you at the ${t}. Book another time on our site or call us.` },
} as const;

export type VisitOutcome = keyof typeof OUTCOMES;

export async function closeVisit(db: DbClient, key: VisitKey, outcome: VisitOutcome, by: Change): Promise<VisitView> {
  return db.transaction(async (tx) => {
    const visit = await findVisit(tx, key);
    const saved = await tx.query(
      `UPDATE appointments SET status = $2, version = version + 1, updated_at = NOW()
       WHERE id = $1 AND status = 'scheduled' AND ($2 = 'cancelled' OR start_at <= NOW()) RETURNING id`,
      [visit.id, outcome]
    );
    if (!saved.rows[0]) throw new Error("VISIT_CLOSED");
    await log(tx, visit, `appointment.${outcome}`, by);
    await tellRenter(tx, visit, { key: outcome, subject: OUTCOMES[outcome].subject, body: OUTCOMES[outcome].body(visit.title), correlationId: by.correlationId });
    return view({ ...visit, status: outcome });
  });
}

/** The flat is rented, so visits still booked will not happen. Each renter is told. */
export async function cancelVisitsForLetFlat(db: DbClient, propertyId: string, correlationId: string): Promise<void> {
  const booked = await db.query<VisitRow>(`${VISIT_SQL} WHERE a.property_id = $1 AND a.appointment_type = 'viewing' AND a.status = 'scheduled'`, [propertyId]);
  for (const visit of booked.rows) {
    await db.query(`UPDATE appointments SET status = 'cancelled', version = version + 1, updated_at = NOW() WHERE id = $1`, [visit.id]);
    await tellRenter(db, visit, { key: "cancelled", subject: "Your visit is cancelled", body: `The ${visit.title} has been rented, so your visit is cancelled. Call us and we will find you another flat.`, correlationId });
  }
}

/** A new private link, for a renter who lost theirs. The old one stops working. */
export async function newVisitLink(db: DbClient, id: string): Promise<{ manageToken: string }> {
  const manageToken = generateOpaqueToken();
  const res = await db.query(`UPDATE appointments SET manage_token_hash = $2 WHERE id = $1 AND status = 'scheduled' RETURNING id`, [id, hashToken(manageToken)]);
  if (!res.rows[0]) throw new Error("VISIT_CLOSED");
  return { manageToken };
}

/** One reminder for each visit in the next day. Running it again adds nothing. */
export async function queueVisitReminders(db: DbClient): Promise<void> {
  // A reminder nobody sent is no use once the visit has started.
  await withdraw(db, `c.id IN (SELECT m.id FROM communications m JOIN appointments a ON m.idempotency_key LIKE 'visit:' || a.id || ':reminder%' WHERE a.start_at < NOW())`);
  const due = await db.query<VisitRow>(
    `${VISIT_SQL} WHERE a.status = 'scheduled' AND a.lead_id IS NOT NULL AND a.start_at BETWEEN NOW() AND $1::timestamptz`,
    [new Date(Date.now() + DAY).toISOString()]
  );
  for (const visit of due.rows) {
    await tellRenter(db, visit, {
      key: "reminder", subject: "Your visit is coming up", correlationId: `reminder:${visit.id}`,
      body: `You are seeing the ${visit.title} on ${visitTimeText(visit.start_at)}. Call us if you cannot come.`,
    });
  }
}
