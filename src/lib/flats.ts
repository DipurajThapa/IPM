import type { DbClient } from "@/db/client";
import { CURRENT_RENT } from "@/lib/rent";
import { ownerPaperIds } from "@/lib/vault";

type When = string | Date;

export interface Flat {
  id: string; complex_name: string; block_tower: string | null; unit: string | null; bhk: number; carpet_area_sqft: number | null; furnishing: string;
  occupancy_status: string; readiness_status: string;
}
export interface FlatOwner { relationship_type: string; property_id: string; person_id: string; ownership_id: string; verification_status: string; full_name: string; email: string | null; phone: string | null; has_login: boolean }
export interface Agreement {
  id: string; property_id: string; owner_person_id: string; service_scope: string; fee_type: string; fee_value: number; status: string;
  visit_frequency: string; placement_fee_paise: number; offer_notes: string | null; sent_at: When | null; accepted_at: When | null;
  accepted_name: string | null; signed_document_id: string | null; activated_at: When | null;
}
export interface Paper { id: string; property_id: string; classification: string; original_filename: string; created_at: When }
export interface KeySet { id: string; property_id: string; label: string; custody_holder: string | null; updated_at: When }
export interface FlatVisit { id: string; property_id: string; inspection_type: string; completed_at: When; summary_notes: string | null; inspector: string | null; photo_ids: string[] }
export interface Tenancy { id: string; property_id: string; tenant_name: string | null; start_date: string; end_date: string; monthly_rent_paise: number; security_deposit_paise: number; status: string; deposit_received_paise: number; tenant_has_login: boolean; tenant_phone: string | null; tenant_email: string | null; agreement_document_id: string | null; deposit_receipts: { id: string; amount_paise: number; reference: string }[] }
/** Someone staff entered as living there, whom the owner did not confirm. */
export interface RefusedTenant { property_id: string; tenant_name: string | null; owner_note: string | null }
/** A tenancy that has ended, and what became of its deposit. */
export interface PastTenancy { id: string; property_id: string; tenant_name: string | null; start_date: string; end_date: string; deposit_received_paise: number; deposit_deducted_paise: number; deposit_disputed_paise: number; deposit_to_return_paise: number; advance_due_back_paise: number; unused_rent_paise: number; unused_rent_status: string | null; deposit_returned_on: string | null; agreement_document_id: string | null }
export interface Renewal { id: string; property_id: string; tenancy_id: string; starts_on: string; new_end_date: string; new_rent_paise: number; status: string; owner_note: string | null }
export interface Payment { id: string; system: boolean; reference: string; amount_paise: number; received_at: string }
export interface RentMonth { id: string; property_id: string; tenancy_id: string; period_key: string; due_date: string; amount_paise: number; status: string; paid_paise: number; paid_at: When | null; payments: Payment[] }
export interface Repair {
  bill_ids: string[];
  request_id: string; property_id: string; category: string; description: string; priority: string; status: string; created_at: When; sla_due_at: When | null; resolution_notes: string | null;
  tenancy_id: string | null; liability: string | null; liability_reason: string | null; bill_id: string | null; bill_paise: number | null; bill_number: string | null; bill_status: string | null;
  work_order_id: string | null; work_status: string | null; work_start: When | null; work_note: string | null; vendor_name: string | null;
  quote_id: string | null; quote_paise: number | null; quote_scope: string | null; quote_status: string | null; owner_note: string | null;
}
export interface Applicant {
  id: string; property_id: string; applicant_name: string; phone: string | null; email: string | null; proposed_rent_paise: number; proposed_move_in: string; status: string;
  owner_summary: string | null; sent_to_owner_at: When | null; owner_decision: string | null; owner_note: string | null; reservation_expires_at: When | null; contact_note: string | null; version: number;
  asked_deposit_paise: number | null;
  /** ID and pay papers sent with the application. Staff only. */
  paper_ids: string[];
}
export interface FlatListing {
  id: string; property_id: string; headline: string; description: string; public_slug: string; publication_state: string; monthly_rent_paise: number; security_deposit_paise: number;
  available_from: string; sent_to_owner_at: When | null; owner_decision: string | null; owner_note: string | null; photo_ids: string[];
  amenities: string[]; version: number; last_verified_at: When | null; visits_booked: number; visits_done: number;
}
export interface Report {
  id: string; property_id: string; owner_person_id: string; complex_name: string; period_key: string; gross_rent_collected_paise: number; approved_expenses_paise: number;
  management_fee_paise: number; placement_fee_paise: number; net_payable_paise: number; status: string; created_at: When;
}

export interface FlatFile extends Flat {
  owner: FlatOwner | null;
  agreement: Agreement | null;
  papers: Paper[];
  keys: KeySet[];
  visits: FlatVisit[];
  tenancy: Tenancy | null;
  refused: RefusedTenant | null;
  past: PastTenancy[];
  renewal: Renewal | null;
  rent: RentMonth[];
  repairs: Repair[];
  applicants: Applicant[];
  reps: FlatOwner[];
  listing: FlatListing | null;
  reports: Report[];
}

const IN = "ANY($1::uuid[])";

const QUERIES = {
  flats: `SELECT p.id, c.name AS complex_name, p.block_tower, p.private_unit_ref AS unit, p.bhk, p.carpet_area_sqft, p.furnishing, p.occupancy_status, p.readiness_status
          FROM properties p JOIN complexes c ON c.id = p.complex_id WHERE p.id = ${IN} ORDER BY p.created_at DESC`,
  owners: `SELECT o.property_id, o.person_id, o.id AS ownership_id, o.verification_status, o.relationship_type, per.full_name, per.email, per.phone,
             EXISTS (SELECT 1 FROM accounts a WHERE a.person_id = per.id AND a.status = 'active') AS has_login
           FROM ownerships o JOIN persons per ON per.id = o.person_id
           WHERE o.property_id = ${IN} AND o.verification_status <> 'rejected' ORDER BY o.created_at DESC`,
  agreements: `SELECT id, property_id, owner_person_id, service_scope, fee_type, fee_value::float8 AS fee_value, status, visit_frequency, placement_fee_paise, offer_notes,
                 sent_at, accepted_at, accepted_name, signed_document_id, activated_at
               FROM management_agreements WHERE property_id = ${IN} AND status <> 'terminated' ORDER BY (status = 'active') DESC, created_at DESC`,
  papers: `SELECT id, owner_entity_id AS property_id, classification, original_filename, created_at FROM documents
           WHERE owner_entity_type = 'property' AND owner_entity_id = ${IN} AND deleted_at IS NULL AND classification <> 'inspection_photo' ORDER BY created_at DESC`,
  keys: `SELECT id, property_id, label, custody_holder, updated_at FROM property_assets WHERE property_id = ${IN} AND asset_type = 'key_set' ORDER BY created_at`,
  visits: `SELECT i.id, i.property_id, i.inspection_type, i.completed_at, i.summary_notes, per.full_name AS inspector,
             ARRAY(SELECT it.evidence_document_id::text FROM inspection_items it WHERE it.inspection_id = i.id AND it.evidence_document_id IS NOT NULL ORDER BY it.room_or_asset) AS photo_ids
           FROM inspections i LEFT JOIN accounts a ON a.id = i.inspector_account_id LEFT JOIN persons per ON per.id = a.person_id
           WHERE i.property_id = ${IN} AND i.status = 'completed' ORDER BY i.completed_at DESC`,
  tenancies: `SELECT t.id, t.property_id, per.full_name AS tenant_name, t.start_date::text, t.end_date::text, ${CURRENT_RENT}::bigint AS monthly_rent_paise, t.security_deposit_paise, t.status, t.agreement_document_id, per.phone AS tenant_phone, per.email AS tenant_email,
                COALESCE(dep.received_paise, 0)::bigint AS deposit_received_paise,
                (SELECT COALESCE(JSON_AGG(JSON_BUILD_OBJECT('id', dr.id, 'amount_paise', dr.amount_paise, 'reference', dr.reference) ORDER BY dr.created_at), '[]')
                   FROM deposit_receipts dr WHERE dr.tenancy_id = t.id AND dr.undone_at IS NULL) AS deposit_receipts,
                EXISTS (SELECT 1 FROM accounts a WHERE a.person_id = per.id AND a.status = 'active') AS tenant_has_login
              FROM tenancies t LEFT JOIN tenancy_parties tp ON tp.tenancy_id = t.id AND tp.party_role = 'primary_tenant' LEFT JOIN persons per ON per.id = tp.person_id
              LEFT JOIN deposit_obligations dep ON dep.tenancy_id = t.id
              WHERE t.property_id = ${IN} AND t.status IN ('signed', 'move_in_pending', 'active', 'notice')`,
  past: `SELECT t.id, t.property_id, per.full_name AS tenant_name, t.start_date::text, t.end_date::text, t.agreement_document_id,
           COALESCE(dep.received_paise, 0)::bigint AS deposit_received_paise, COALESCE(dep.approved_deductions_paise, 0)::bigint AS deposit_deducted_paise,
           COALESCE(dep.disputed_paise, 0)::bigint AS deposit_disputed_paise, COALESCE(dep.refunded_paise, 0)::bigint AS deposit_to_return_paise, COALESCE(dep.advance_due_back_paise, 0)::bigint AS advance_due_back_paise, COALESCE(dep.unused_rent_paise, 0)::bigint AS unused_rent_paise, dep.unused_rent_status,
           (dep.returned_at AT TIME ZONE 'Asia/Kolkata')::date::text AS deposit_returned_on
         FROM tenancies t LEFT JOIN tenancy_parties tp ON tp.tenancy_id = t.id AND tp.party_role = 'primary_tenant' LEFT JOIN persons per ON per.id = tp.person_id
         LEFT JOIN deposit_obligations dep ON dep.tenancy_id = t.id
         WHERE t.property_id = ${IN} AND t.status = 'ended' ORDER BY t.updated_at DESC`,
  refused: `SELECT t.property_id, per.full_name AS tenant_name, t.owner_note
            FROM tenancies t LEFT JOIN tenancy_parties tp ON tp.tenancy_id = t.id AND tp.party_role = 'primary_tenant' LEFT JOIN persons per ON per.id = tp.person_id
            WHERE t.property_id = ${IN} AND t.status = 'voided'
              AND NOT EXISTS (SELECT 1 FROM tenancies newer WHERE newer.property_id = t.property_id AND newer.created_at > t.created_at)
            ORDER BY t.created_at DESC`,
  renewals: `SELECT r.id, t.property_id, r.tenancy_id, r.starts_on::text, r.new_end_date::text, r.new_rent_paise, r.status, r.owner_note
             FROM tenancy_renewals r JOIN tenancies t ON t.id = r.tenancy_id
             WHERE t.property_id = ${IN} AND t.status IN ('active', 'notice') AND r.status <> 'replaced'
               AND (r.status <> 'approved' OR r.starts_on > (NOW() AT TIME ZONE 'Asia/Kolkata')::date) ORDER BY r.created_at DESC`,
  rent: `SELECT ch.id, ch.property_id, ch.tenancy_id, ch.period_key, ch.due_date::text, ch.amount_paise, ch.status,
           COALESCE(SUM(pa.allocated_paise) FILTER (WHERE NOT pa.is_reversed), 0)::bigint AS paid_paise,
           MAX(pay.received_at) FILTER (WHERE NOT pa.is_reversed) AS paid_at,
           COALESCE(JSON_AGG(JSON_BUILD_OBJECT('id', pay.id, 'system', pay.provider IN ('repair_credit', 'deposit', 'rent_ahead'), 'reference', CASE pay.provider WHEN 'repair_credit' THEN 'a repair the tenant paid for' WHEN 'deposit' THEN 'taken from the deposit' WHEN 'rent_ahead' THEN 'from rent paid ahead' ELSE pay.provider_txn_ref END, 'amount_paise', pa.allocated_paise, 'received_at', pay.received_at) ORDER BY pay.received_at)
             FILTER (WHERE pay.id IS NOT NULL AND NOT pa.is_reversed), '[]') AS payments
         FROM charges ch LEFT JOIN payment_allocations pa ON pa.charge_id = ch.id LEFT JOIN payments pay ON pay.id = pa.payment_id
         WHERE ch.property_id = ${IN} AND ch.category = 'rent' AND ch.status <> 'waived' GROUP BY ch.id ORDER BY ch.period_key DESC`,
  repairs: `SELECT sr.id AS request_id, sr.property_id, sr.category, sr.description, sr.priority, sr.status, sr.created_at, sr.sla_due_at, sr.resolution_notes, sr.tenancy_id, sr.liability, sr.liability_reason,
              tb.id AS bill_id, tb.amount_paise AS bill_paise, tb.bill_number, tb.status AS bill_status,
              wo.id AS work_order_id, wo.status AS work_status, wo.scheduled_start AS work_start, wo.cancel_reason AS work_note, org.display_name AS vendor_name,
              q.id AS quote_id, q.amount_paise AS quote_paise, q.scope_text AS quote_scope, q.status AS quote_status, q.owner_note,
              ARRAY(SELECT d.id::text FROM documents d WHERE d.owner_entity_type = 'work_order' AND d.owner_entity_id = wo.id AND d.classification = 'invoice' AND d.deleted_at IS NULL ORDER BY d.created_at) AS bill_ids
            FROM service_requests sr
            LEFT JOIN LATERAL (
              SELECT * FROM work_orders w WHERE w.request_id = sr.id AND w.status <> 'cancelled' AND (w.status <> 'completed' OR sr.status IN ('closed', 'resolved'))
              ORDER BY w.created_at DESC LIMIT 1) wo ON TRUE
            LEFT JOIN vendors v ON v.id = wo.vendor_id LEFT JOIN organisations org ON org.id = v.organisation_id
            LEFT JOIN LATERAL (SELECT * FROM quotes WHERE work_order_id = wo.id ORDER BY revision DESC LIMIT 1) q ON TRUE
            LEFT JOIN LATERAL (SELECT * FROM tenant_bills WHERE request_id = sr.id ORDER BY created_at DESC LIMIT 1) tb ON TRUE
            WHERE sr.property_id = ${IN} ORDER BY sr.created_at DESC`,
  applicants: `SELECT a.id, a.property_id, per.full_name AS applicant_name, per.phone, per.email, a.proposed_rent_paise, a.proposed_move_in::text, a.status,
                 a.owner_summary, a.sent_to_owner_at, a.owner_decision, a.owner_note, a.reservation_expires_at, a.contact_note, a.version, a.asked_deposit_paise,
                 ARRAY(SELECT d.id::text FROM documents d WHERE d.owner_entity_type = 'application' AND d.owner_entity_id = a.id AND d.deleted_at IS NULL ORDER BY d.created_at) AS paper_ids
               FROM applications a JOIN persons per ON per.id = a.applicant_person_id WHERE a.property_id = ${IN} ORDER BY a.created_at DESC`,
  listings: `SELECT l.id, l.property_id, l.headline, l.description, l.public_slug, l.publication_state, l.monthly_rent_paise, l.security_deposit_paise, l.available_from::text,
               l.sent_to_owner_at, l.owner_decision, l.owner_note, l.amenities, l.version, l.last_verified_at,
               (SELECT COUNT(*)::int FROM appointments a WHERE a.property_id = l.property_id AND a.appointment_type = 'viewing' AND a.status = 'scheduled' AND a.start_at > NOW()) AS visits_booked,
               (SELECT COUNT(*)::int FROM appointments a WHERE a.property_id = l.property_id AND a.appointment_type = 'viewing' AND a.status = 'attended') AS visits_done,
               ARRAY(SELECT d.id::text FROM documents d WHERE d.owner_entity_type = 'listing' AND d.owner_entity_id = l.id AND d.access_policy = 'public_approved' AND d.deleted_at IS NULL ORDER BY d.sort_order, d.created_at) AS photo_ids
             FROM listings l WHERE l.property_id = ${IN} AND l.publication_state <> 'archived' ORDER BY (l.publication_state IN ('withdrawn', 'let')), l.created_at DESC`,
  reports: `SELECT os.id, os.property_id, os.owner_person_id, c.name AS complex_name, os.period_key, os.gross_rent_collected_paise, os.approved_expenses_paise, os.management_fee_paise, os.placement_fee_paise, os.net_payable_paise, os.status, os.created_at
            FROM owner_statements os JOIN properties p ON p.id = os.property_id JOIN complexes c ON c.id = p.complex_id
            WHERE os.property_id = ${IN} ORDER BY os.period_key DESC`,
};

/** Everything known about each flat. With `ownerPersonId`, the owner, agreement and reports are that person's own, never another claimant's. */
export async function loadFlatFiles(db: DbClient, propertyIds: string[], ownerPersonId?: string): Promise<FlatFile[]> {
  if (propertyIds.length === 0) return [];
  const run = async <T>(sql: string) => (await db.query<T>(sql, [propertyIds])).rows;
  const flats = await run<Flat>(QUERIES.flats);
  const owners = await run<FlatOwner>(QUERIES.owners);
  const agreements = await run<Agreement>(QUERIES.agreements);
  const papers = await run<Paper>(QUERIES.papers);
  const keys = await run<KeySet>(QUERIES.keys);
  const visits = await run<FlatVisit>(QUERIES.visits);
  const tenancies = await run<Tenancy>(QUERIES.tenancies);
  const past = await run<PastTenancy>(QUERIES.past);
  const renewals = await run<Renewal>(QUERIES.renewals);
  const refused = await run<RefusedTenant>(QUERIES.refused);
  const rent = await run<RentMonth>(QUERIES.rent);
  const repairs = await run<Repair>(QUERIES.repairs);
  const applicants = await run<Applicant>(QUERIES.applicants);
  const listings = await run<FlatListing>(QUERIES.listings);
  const reports = await run<Report>(QUERIES.reports);

  return flats.map((flat) => {
    const linked = owners.filter((o) => o.property_id === flat.id);
    const self = linked.find((o) => o.person_id === ownerPersonId);
    // Someone acting for the owner sees the owner's agreement and reports.
    const actsForOwner = self?.relationship_type === "authorised_rep" && self.verification_status === "verified";
    const principal = !ownerPersonId || actsForOwner ? linked.find((o) => o.relationship_type === "owner" && (!ownerPersonId || o.verification_status === "verified")) : self;
    const mine = <T extends { property_id: string }>(rows: T[]) => rows.filter((r) => r.property_id === flat.id);
    return {
      ...flat,
      owner: principal ?? null,
      reps: ownerPersonId ? [] : linked.filter((o) => o.relationship_type === "authorised_rep"),
      agreement: mine(agreements).find((a) => !ownerPersonId || a.owner_person_id === principal?.person_id) ?? null,
      papers: mine(papers),
      keys: mine(keys),
      visits: mine(visits),
      tenancy: mine(tenancies)[0] ?? null,
      refused: mine(refused)[0] ?? null,
      past: mine(past),
      renewal: mine(renewals)[0] ?? null,
      rent: mine(rent),
      repairs: mine(repairs),
      applicants: mine(applicants),
      listing: mine(listings)[0] ?? null,
      reports: mine(reports).filter((r) => !ownerPersonId || r.owner_person_id === principal?.person_id),
    };
  });
}

/** Only flats this person can open today. Until ownership is proved they see the offer and their own papers, nothing else. */
export async function loadOwnerFlats(db: DbClient, session: { accountId: string; personId: string }): Promise<FlatFile[]> {
  const res = await db.query<{ property_id: string; verified: boolean }>(
    `SELECT o.property_id, BOOL_OR(o.verification_status = 'verified') AS verified
     FROM ownerships o
     JOIN role_grants rg ON rg.scope_type = 'property' AND rg.scope_id = o.property_id AND rg.account_id = $1
       AND rg.role IN ('owner', 'owner_rep') AND rg.revoked_at IS NULL AND (rg.effective_until IS NULL OR rg.effective_until > NOW())
     WHERE o.person_id = $2 AND o.verification_status <> 'rejected' AND (o.valid_until IS NULL OR o.valid_until > NOW())
     GROUP BY o.property_id`,
    [session.accountId, session.personId]
  );
  const verified = new Set(res.rows.filter((r) => r.verified).map((r) => r.property_id));
  const propertyIds = res.rows.map((r) => r.property_id);
  const files = await loadFlatFiles(db, propertyIds, session.personId);
  const allowed = await ownerPaperIds(db, session.accountId, propertyIds);
  return files.map((f) => {
    const papers = f.papers.filter((p) => allowed.has(p.id));
    if (!verified.has(f.id)) {
      return { ...f, papers, keys: [], visits: [], tenancy: null, refused: null, past: [], renewal: null, rent: [], repairs: [], applicants: [], listing: null, reports: [] };
    }
    // Applicants appear once staff have met them and written a summary. Their contact details stay with staff.
    return { ...f, papers, applicants: f.applicants.filter((a) => a.sent_to_owner_at).map((a) => ({ ...a, phone: null, email: null, contact_note: null, paper_ids: [] })), tenancy: f.tenancy && { ...f.tenancy, tenant_phone: null, tenant_email: null } };
  });
}
