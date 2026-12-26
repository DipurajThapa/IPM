import type { DbClient } from "@/db/client";
import { hasScopedAccess } from "@/lib/auth";
import { OWNED_FLATS } from "@/lib/owner-decisions";

export const FILES_OF = ["request", "tenancy", "statement"] as const;
export type FilesOf = (typeof FILES_OF)[number];

/** Who may see and add the photos and receipts on a repair, a tenancy or a monthly report. */
export async function canUseFiles(db: DbClient, accountId: string, of: FilesOf, id: string): Promise<boolean> {
  if (await hasScopedAccess(db, accountId, ["admin"])) return true;
  const me = (await db.query<{ person_id: string }>(`SELECT person_id FROM accounts WHERE id = $1 AND status = 'active'`, [accountId])).rows[0];
  if (!me) return false;
  const found = async (sql: string) => (await db.query(sql, [accountId, me.person_id, id])).rows.length > 0;
  const tenant = async (tenancyId: string | null) => Boolean(tenancyId) && hasScopedAccess(db, accountId, ["tenant"], { scopeType: "tenancy", scopeId: tenancyId! });
  // Where another owner has handed the flat over since, what was recorded in their time stays closed.
  const since = (alias: string) => `${alias}.created_at >= COALESCE((SELECT MAX(effective_until) FROM management_agreements
    WHERE property_id = ${alias}.property_id AND owner_person_id <> $2 AND status = 'terminated'), '-infinity')`;
  if (of === "statement") return found(`SELECT 1 FROM owner_statements WHERE id = $3 AND owner_person_id = $2 AND property_id IN ${OWNED_FLATS}`);
  if (of === "tenancy") return (await found(`SELECT 1 FROM tenancies t WHERE id = $3 AND status <> 'voided' AND property_id IN ${OWNED_FLATS} AND ${since("t")}`)) || tenant(id);
  if (await found(`SELECT 1 FROM service_requests s WHERE id = $3 AND property_id IN ${OWNED_FLATS} AND ${since("s")}`)) return true;
  const req = (await db.query<{ tenancy_id: string | null }>(`SELECT tenancy_id FROM service_requests WHERE id = $1`, [id])).rows[0];
  if (await tenant(req?.tenancy_id ?? null)) return true;
  // A repairer sees them only for a job the owner has said yes to.
  return (await db.query(
    `SELECT 1 FROM work_orders w JOIN quotes q ON q.work_order_id = w.id AND q.status = 'approved' JOIN vendors v ON v.id = w.vendor_id AND v.status = 'active'
       JOIN role_grants rg ON rg.account_id = $2 AND rg.role IN ('vendor_manager', 'technician') AND rg.revoked_at IS NULL AND (rg.effective_until IS NULL OR rg.effective_until > NOW())
        AND ((rg.scope_type = 'organisation' AND rg.scope_id = v.organisation_id) OR (rg.scope_type = 'work_order' AND rg.scope_id = w.id))
     WHERE w.request_id = $1 AND w.status NOT IN ('cancelled', 'declined') LIMIT 1`,
    [id, accountId]
  )).rows.length > 0;
}
