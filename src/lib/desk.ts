import type { DbClient } from "@/db/client";
import { dueFollowUps, type FollowUp } from "@/lib/follow-up";
import { loadFlatFiles, type FlatFile } from "@/lib/flats";
import { crmIsConnected } from "@/lib/integrations/zoho-crm";
import { waitingMessages, type WaitingMessage } from "@/lib/messages";
import type { RenterNeeds } from "@/lib/renter-needs";
import { runRounds } from "@/lib/rounds";

const PAGE_ROWS = 200;
const MOST_ROWS = 5000;

export interface DeskLead {
  id: string; source: string; intent: string; full_name: string; email: string | null; phone: string | null; locality: string | null;
  property_summary: string | null; notes: string | null; status: string; crm_sync_status: string; duplicate_of_lead_id: string | null;
  needs_json: RenterNeeds; version: number; created_at: string;
}
export interface DeskVisit { id: string; property_id: string; title: string; unit: string | null; start_at: string; status: string; full_name: string | null; phone: string | null; email: string | null }

export interface DeskVendor { id: string; organisation_id: string; name: string; trades: string[]; has_login: boolean }

import type { DeskGuide } from "@/lib/guides";
import type { DeskLogin } from "@/lib/logins";

export interface Desk {
  /** Added for the signed-in staff member by the desk route. */
  logins?: DeskLogin[];
  manager?: boolean;
  guides?: DeskGuide[];
  /** True when some list is cut off and older records can be asked for. */
  more: boolean;
  flats: FlatFile[]; leads: DeskLead[]; visits: DeskVisit[]; messages: WaitingMessage[];
  followUps: FollowUp[];
  complexes: { id: string; name: string }[]; vendors: DeskVendor[]; crmConnected: boolean;
}

/** One load for the whole staff desk. */
export async function loadDesk(db: DbClient, asked = PAGE_ROWS): Promise<Desk> {
  const limit = Math.min(asked, MOST_ROWS);
  await runRounds(db);
  const ids = await db.query<{ id: string }>(`SELECT id FROM properties WHERE occupancy_status <> 'archived' ORDER BY created_at DESC LIMIT ${limit}`);
  const leads = await db.query<DeskLead>(
    `SELECT id, source, intent, full_name, email, phone, locality, property_summary, notes, status, crm_sync_status, duplicate_of_lead_id, needs_json, version, created_at
     FROM leads ORDER BY created_at DESC LIMIT ${limit}`
  );
  const visits = await db.query<DeskVisit>(
    `SELECT a.id, a.property_id, p.bhk || ' BHK at ' || c.name AS title, p.private_unit_ref AS unit, a.start_at, a.status,
            COALESCE(l.full_name, per.full_name) AS full_name, COALESCE(l.phone, per.phone) AS phone, COALESCE(l.email, per.email) AS email
     FROM appointments a JOIN properties p ON p.id = a.property_id JOIN complexes c ON c.id = p.complex_id
     LEFT JOIN leads l ON l.id = a.lead_id LEFT JOIN persons per ON per.id = a.party_person_id
     WHERE a.appointment_type = 'viewing' ORDER BY (a.status = 'scheduled') DESC, a.start_at DESC LIMIT ${limit}`
  );
  const complexes = await db.query<{ id: string; name: string }>(`SELECT id, name FROM complexes ORDER BY name`);
  const vendors = await db.query<DeskVendor>(
    `SELECT v.id, v.organisation_id, o.display_name AS name, v.service_categories AS trades,
            EXISTS (SELECT 1 FROM role_grants rg WHERE rg.scope_type = 'organisation' AND rg.scope_id = v.organisation_id AND rg.revoked_at IS NULL) AS has_login
     FROM vendors v JOIN organisations o ON o.id = v.organisation_id WHERE v.status = 'active' ORDER BY o.display_name`
  );
  return {
    more: [ids, leads, visits].some((r) => r.rows.length === limit) && limit < MOST_ROWS,
    flats: await loadFlatFiles(db, ids.rows.map((r) => r.id)),
    leads: leads.rows, visits: visits.rows, messages: await waitingMessages(db), followUps: await dueFollowUps(db),
    complexes: complexes.rows, vendors: vendors.rows, crmConnected: crmIsConnected(),
  };
}
