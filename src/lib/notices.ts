import type { DbClient } from "@/db/client";
import { SITE, siteUrl } from "@/config/site";
import { rupees } from "@/components/kit/words";
import { queueNotification } from "@/lib/notifications";

/** Messages no longer true are taken off the list before anyone sends them. */
async function withdraw(db: DbClient, where: string, params: unknown[] = []): Promise<void> {
  await db.query(
    `WITH old AS (
       UPDATE notification_deliveries SET status = 'suppressed' WHERE status = 'queued' AND communication_id IN (SELECT id FROM communications c WHERE ${where})
       RETURNING communication_id
     )
     UPDATE outbox_events SET status = 'succeeded', processed_at = NOW() WHERE event_type = 'notification.send' AND entity_id IN (SELECT communication_id FROM old)`,
    params
  );
}

/** A no on the enquiry's own phone or email, given after the yes in hand, blocks it: that is where the message would go. */
const stoppedSince = (seq: string) => `EXISTS (SELECT 1 FROM consent_records w WHERE w.purpose = 'matching_flats' AND w.action = 'withdrawn' AND w.seq > ${seq}
  AND w.contact_key IN (LOWER(l.email), RIGHT(REGEXP_REPLACE(l.phone, '\\D', '', 'g'), 10)))`;

interface Match { lead_id: string; full_name: string; email: string | null; listing_id: string; public_slug: string; title: string; rent: string; free: string; stop_token: string; key: string }

/** Flats on the site, and the people who said yes to hearing about one like it and have no home with us now. */
const MATCHES = `
  SELECT l.id AS lead_id, l.full_name, l.email, v.listing_id, v.public_slug, v.bhk || ' BHK at ' || v.complex_name AS title,
         v.monthly_rent_paise::text AS rent, li.available_from::text AS free, c.stop_token, c.contact_key AS key
  FROM (SELECT DISTINCT ON (contact_key) * FROM consent_records WHERE purpose = 'matching_flats' ORDER BY contact_key, seq DESC) c
  JOIN leads l ON l.id = c.lead_id AND l.status <> 'withdrawn'
  JOIN listing_public_view v ON (l.needs_json->>'bhk' IS NULL OR v.bhk = (l.needs_json->>'bhk')::int)
    AND (l.needs_json->>'maxRentInr' IS NULL OR v.monthly_rent_paise <= (l.needs_json->>'maxRentInr')::bigint * 100)
  JOIN listings li ON li.id = v.listing_id
  WHERE c.action = 'given' AND NOT ${stoppedSince("c.seq")} AND NOT EXISTS (
    SELECT 1 FROM tenancies t JOIN tenancy_parties tp ON tp.tenancy_id = t.id JOIN persons p ON p.id = tp.person_id
    WHERE t.status IN ('signed', 'move_in_pending', 'active', 'notice')
      AND (LOWER(p.email) = c.contact_key OR RIGHT(REGEXP_REPLACE(p.phone, '\\D', '', 'g'), 10) = c.contact_key))
  LIMIT 200`;

export async function queueMatches(db: DbClient): Promise<void> {
  await withdraw(db, `c.template_key = 'flat_match' AND (
    NOT EXISTS (SELECT 1 FROM listing_public_view v WHERE v.listing_id::text = SPLIT_PART(c.idempotency_key, ':', 2))
    OR NOT EXISTS (SELECT 1 FROM listings li WHERE li.id::text = SPLIT_PART(c.idempotency_key, ':', 2) AND li.available_from::text = SPLIT_PART(c.idempotency_key, ':', 3))
    OR COALESCE((SELECT r.action FROM consent_records r
        WHERE r.contact_key = SPLIT_PART(c.idempotency_key, ':', 4) ORDER BY r.seq DESC LIMIT 1), 'withdrawn') <> 'given'
    OR EXISTS (SELECT 1 FROM leads l WHERE l.id = c.lead_id AND ${stoppedSince(
      "(SELECT MAX(g.seq) FROM consent_records g WHERE g.action = 'given' AND g.contact_key = SPLIT_PART(c.idempotency_key, ':', 4))")}))`);
  for (const m of (await db.query<Match>(MATCHES)).rows) {
    await queueNotification(db, {
      leadId: m.lead_id, channel: m.email ? "email" : "whatsapp", purpose: "offer", templateKey: "flat_match",
      subject: "A flat that suits you is free",
      bodyPreview: `Hello ${m.full_name}. A ${m.title} is free at ${rupees(m.rent)} a month: ${siteUrl()}/rentals/${m.public_slug} To stop these messages: ${siteUrl()}/stop#${m.stop_token} Ibhan, ${SITE.phoneDisplay}`,
      idempotencyKey: `match:${m.listing_id}:${m.free}:${m.key}`, correlationId: `match:${m.listing_id}`,
    });
  }
}

interface Turn { person_id: string; full_name: string; email: string | null; key: string; what: string }

const ACCOUNT = `JOIN persons p ON p.id = %s JOIN accounts a ON a.person_id = p.id AND a.status = 'active'`;
const to = (person: string) => ACCOUNT.replace("%s", person);
const OWNER_OF = (flat: string) => `JOIN ownerships o ON o.property_id = ${flat} AND o.verification_status = 'verified' ${to("o.person_id")}`;
const ROW = `p.id AS person_id, p.full_name, a.email`;

/** Everything waiting on an owner, tenant or repairer who has a login. */
const TURNS = [
  `SELECT ${ROW}, 'offer:' || m.id || ':' || EXTRACT(EPOCH FROM m.sent_at)::bigint AS key, 'Your offer from Ibhan is waiting for your answer.' AS what
   FROM management_agreements m ${to("m.owner_person_id")} WHERE m.status = 'pending_signature' AND m.accepted_at IS NULL AND m.signed_document_id IS NULL AND m.sent_at IS NOT NULL`,
  `SELECT ${ROW}, 'listing:' || l.id || ':' || EXTRACT(EPOCH FROM l.sent_to_owner_at)::bigint AS key, 'The listing for your flat is waiting for your yes.' AS what
   FROM listings l ${OWNER_OF("l.property_id")} WHERE l.publication_state = 'draft' AND l.sent_to_owner_at IS NOT NULL AND l.owner_decision IS NULL`,
  `SELECT ${ROW}, 'applicant:' || x.id AS key, 'Someone wants to rent your flat. Please say yes or no.' AS what
   FROM applications x ${OWNER_OF("x.property_id")} WHERE x.status = 'under_review' AND x.sent_to_owner_at IS NOT NULL AND x.owner_decision IS NULL`,
  `SELECT ${ROW}, 'renewal:' || r.id AS key, 'A renewal of the rent agreement is waiting for your answer.' AS what
   FROM tenancy_renewals r JOIN tenancies t ON t.id = r.tenancy_id ${OWNER_OF("t.property_id")} WHERE r.status = 'waiting'`,
  `SELECT ${ROW}, 'quote:' || q.id AS key, 'A repair price is waiting for your approval.' AS what
   FROM quotes q JOIN work_orders w ON w.id = q.work_order_id ${OWNER_OF("w.property_id")} WHERE q.status = 'submitted'`,
  `SELECT ${ROW}, 'job:' || w.id || ':' || p.id AS key, 'Ibhan has a repair job for you. Please choose a date.' AS what
   FROM work_orders w JOIN vendors v ON v.id = w.vendor_id JOIN role_grants rg ON rg.scope_type = 'organisation' AND rg.scope_id = v.organisation_id AND rg.revoked_at IS NULL
   JOIN accounts a ON a.id = rg.account_id AND a.status = 'active' JOIN persons p ON p.id = a.person_id WHERE w.status = 'assigned'`,
  `SELECT ${ROW}, 'rent:' || ch.id AS key, 'Your rent for ' || ch.period_key || ' is not recorded yet.' AS what
   FROM charges ch JOIN tenancy_parties tp ON tp.tenancy_id = ch.tenancy_id AND tp.party_role = 'primary_tenant' ${to("tp.person_id")}
   WHERE ch.category = 'rent' AND ch.status IN ('due', 'partial', 'overdue') AND ch.due_date < (NOW() AT TIME ZONE 'Asia/Kolkata')::date`,
];

export async function queueTurnNotices(db: DbClient): Promise<void> {
  const due: Turn[] = [];
  for (const sql of TURNS) due.push(...(await db.query<Turn>(sql)).rows);
  await withdraw(db, `c.purpose = 'your_turn' AND NOT (c.idempotency_key = ANY($1::text[]))`, [due.map((t) => `turn:${t.key}`)]);
  for (const t of due) {
    await queueNotification(db, {
      personId: t.person_id, channel: "email", purpose: "your_turn", templateKey: "your_turn", subject: "Something is waiting for you",
      bodyPreview: `Hello ${t.full_name}. ${t.what} Sign in: ${siteUrl()}/account Ibhan, ${SITE.phoneDisplay}`,
      idempotencyKey: `turn:${t.key}`, correlationId: `turn:${t.key}`,
    });
  }
}
