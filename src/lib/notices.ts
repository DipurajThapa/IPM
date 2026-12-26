import type { DbClient } from "@/db/client";
import { SITE, siteUrl } from "@/config/site";
import { rupees } from "@/components/kit/words";
import { queueNotification } from "@/lib/notifications";

/** Messages no longer true are taken off the list before anyone sends them. */
export async function withdraw(db: DbClient, where: string, params: unknown[] = []): Promise<void> {
  await db.query(
    `WITH old AS (
       UPDATE notification_deliveries SET status = 'suppressed', error_message = 'withdrawn' WHERE status = 'queued' AND communication_id IN (SELECT id FROM communications c WHERE ${where})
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

interface Turn { person_id: string; full_name: string; email: string | null; has_login: boolean; key: string; what: string; news?: true }

// Owners and tenants hear from us whether or not they have a login. Without one the message carries no sign-in link.
const to = (person: string) => `JOIN persons p ON p.id = ${person} LEFT JOIN accounts a ON a.person_id = p.id AND a.status = 'active'`;
const OWNER_OF = (flat: string) => `JOIN ownerships o ON o.property_id = ${flat} AND o.verification_status = 'verified' ${to("o.person_id")}`;
const TENANT_OF = (tenancy: string) => `JOIN tenancy_parties tp ON tp.tenancy_id = ${tenancy} AND tp.party_role = 'primary_tenant' ${to("tp.person_id")}`;
const ROW = `p.id AS person_id, p.full_name, COALESCE(a.email, p.email) AS email, a.id IS NOT NULL AS has_login`;
// ponytail: news stays on the list for a week, then drops off even if nobody sent it.
const RECENT = (at: string) => `${at} > NOW() - INTERVAL '7 days'`;

/** Everything waiting on an owner, tenant or repairer. */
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
  `SELECT ${ROW}, 'tenant-bill:' || b.id AS key, 'Your tenant paid for a repair. Please say whether it comes off their rent.' AS what
   FROM tenant_bills b ${OWNER_OF("b.property_id")} WHERE b.status = 'waiting'`,
  `SELECT ${ROW}, 'unused-rent:' || t.id AS key, 'A tenant left part way through a month. Please say whether the rent for the unused days goes back.' AS what
   FROM deposit_obligations d JOIN tenancies t ON t.id = d.tenancy_id ${OWNER_OF("t.property_id")} WHERE d.unused_rent_status = 'waiting'`,
  // A manager hears of a repair still open a day after its deadline.
  `SELECT p.id AS person_id, p.full_name, a.email, TRUE AS has_login, 'late-repair:' || s.id || ':' || EXTRACT(EPOCH FROM s.sla_due_at)::bigint || ':' || p.id AS key,
     'A repair at ' || c.name || ' is more than a day past its deadline. Open the staff desk to see it.' AS what
   FROM service_requests s JOIN properties pr ON pr.id = s.property_id JOIN complexes c ON c.id = pr.complex_id
   JOIN role_grants rg ON rg.role = 'admin' AND rg.revoked_at IS NULL AND (rg.effective_until IS NULL OR rg.effective_until > NOW())
   JOIN accounts a ON a.id = rg.account_id AND a.status = 'active' JOIN persons p ON p.id = a.person_id AND NOT p.desk_limited
   WHERE s.status NOT IN ('closed', 'cancelled', 'resolved') AND s.sla_due_at < NOW() - INTERVAL '1 day'`,
  // A repairer hears only after the owner's yes, and again for each new price or if the work is sent back.
  `SELECT p.id AS person_id, p.full_name, a.email, TRUE AS has_login, 'job:' || w.id || ':' || q.id || ':' || (SELECT COUNT(*) FROM completion_evidences ce WHERE ce.work_order_id = w.id AND ce.qa_status = 'rework_required') || ':' || p.id AS key,
     CASE WHEN w.status = 'rework' THEN 'A repair job needs another visit. Please choose a date.' ELSE 'Ibhan has a repair job for you. Please choose a date.' END AS what
   FROM work_orders w JOIN quotes q ON q.work_order_id = w.id AND q.status = 'approved' JOIN vendors v ON v.id = w.vendor_id
   JOIN role_grants rg ON rg.scope_type = 'organisation' AND rg.scope_id = v.organisation_id AND rg.revoked_at IS NULL
   JOIN accounts a ON a.id = rg.account_id AND a.status = 'active' JOIN persons p ON p.id = a.person_id WHERE w.status IN ('assigned', 'rework')`,
  // One reminder per tenant for everything owed: 1, 7 and 15 days after the latest month fell late.
  `SELECT ${ROW}, 'rent:' || late.newest || ':' || CASE WHEN late.days >= 15 THEN 15 WHEN late.days >= 7 THEN 7 ELSE 1 END AS key,
     'Your rent of Rs ' || TO_CHAR(late.owed / 100.0, 'FM99999999990') || ' for ' || late.months || ' is not recorded yet.' AS what
   FROM (
     SELECT ch.tenancy_id, (ARRAY_AGG(ch.id ORDER BY ch.due_date DESC))[1] AS newest, STRING_AGG(TO_CHAR(TO_DATE(ch.period_key, 'YYYY-MM'), 'FMMonth YYYY'), ', ' ORDER BY ch.period_key) AS months,
       (NOW() AT TIME ZONE 'Asia/Kolkata')::date - MAX(ch.due_date) AS days,
       SUM(ch.amount_paise - COALESCE((SELECT SUM(pa.allocated_paise) FROM payment_allocations pa WHERE pa.charge_id = ch.id AND NOT pa.is_reversed), 0)) AS owed
     FROM charges ch
     WHERE ch.category = 'rent' AND ch.status IN ('due', 'partial', 'overdue') AND ch.due_date < (NOW() AT TIME ZONE 'Asia/Kolkata')::date
     GROUP BY ch.tenancy_id
   ) late ${TENANT_OF("late.tenancy_id")}`,
];

/** Things that happened and someone should hear of. */
const NEWS = [
  `SELECT ${ROW}, 'applied:' || x.id AS key, 'We have your application and will call you.' AS what
   FROM applications x ${to("x.applicant_person_id")} WHERE x.status = 'submitted' AND ${RECENT("x.created_at")}`,
  `SELECT ${ROW}, 'visit-time:' || w.id || ':' || EXTRACT(EPOCH FROM w.scheduled_start)::bigint AS key,
     'The repairer is coming on ' || TO_CHAR(w.scheduled_start AT TIME ZONE 'Asia/Kolkata', 'DD Mon, HH12:MI AM') || '.' AS what
   FROM work_orders w JOIN service_requests s ON s.id = w.request_id ${TENANT_OF("s.tenancy_id")} WHERE w.status = 'scheduled' AND w.scheduled_start > NOW()`,
  `SELECT ${ROW}, 'repair-closed:' || e.id AS key, 'Your repair is marked as finished. Call us if it is not right.' AS what
   FROM service_requests s JOIN audit_events e ON e.entity_type = 'service_request' AND e.entity_id = s.id AND e.action = 'service_request.closed'
   ${TENANT_OF("s.tenancy_id")} WHERE s.status = 'closed' AND ${RECENT("e.occurred_at")}`,
  `SELECT ${ROW}, 'report:' || st.id AS key, 'Your report for ' || TO_CHAR(TO_DATE(st.period_key, 'YYYY-MM'), 'FMMonth YYYY') || ' is ready.' AS what
   FROM owner_statements st ${to("st.owner_person_id")} WHERE ${RECENT("st.created_at")}`,
  `SELECT ${ROW}, 'renewed:' || r.id AS key, 'The owner agreed to renew your rent agreement.' AS what
   FROM tenancy_renewals r ${TENANT_OF("r.tenancy_id")} WHERE r.status = 'approved' AND ${RECENT("r.decided_at")}`,
  `SELECT ${ROW}, 'notice:' || t.id AS key, 'Notice has been given on the tenancy of your flat. We will call you.' AS what
   FROM tenancies t ${OWNER_OF("t.property_id")} WHERE t.status = 'notice' AND ${RECENT("t.updated_at")}`,
];

export async function queueTurnNotices(db: DbClient): Promise<void> {
  const due: Turn[] = [];
  for (const sql of TURNS) due.push(...(await db.query<Turn>(sql)).rows);
  for (const sql of NEWS) due.push(...(await db.query<Turn>(sql)).rows.map((t) => ({ ...t, news: true as const })));
  await withdraw(db, `c.purpose = 'your_turn' AND NOT (c.idempotency_key = ANY($1::text[]))`, [due.map((t) => `turn:${t.key}`)]);
  for (const t of due) {
    const next = t.has_login ? `Sign in: ${siteUrl()}/account` : t.news ? "" : "Please call or reply to us.";
    await queueNotification(db, {
      personId: t.person_id, channel: t.email ? "email" : "whatsapp", purpose: "your_turn", templateKey: "your_turn",
      subject: t.news ? "News from Ibhan" : "Something is waiting for you",
      bodyPreview: `Hello ${t.full_name}. ${t.what} ${next} Ibhan, ${SITE.phoneDisplay}`.replace(/ {2,}/g, " "),
      idempotencyKey: `turn:${t.key}`, correlationId: `turn:${t.key}`,
    });
  }
}
