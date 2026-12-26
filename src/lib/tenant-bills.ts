import { randomUUID } from "crypto";
import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";
import { cancelServiceRequest } from "@/lib/service-ops";

interface Actor { actorAccountId: string | null; correlationId: string }

const PAID_ON_CHARGE = `COALESCE((SELECT SUM(pa.allocated_paise) FROM payment_allocations pa WHERE pa.charge_id = ch.id AND NOT pa.is_reversed), 0)`;

/** Settles owed rent, oldest month first, from money the tenant has already put in. Returns how much it used. */
export async function creditRent(tx: DbClient, input: Actor & { tenancyId: string; propertyId: string; provider: "repair_credit" | "deposit" | "rent_ahead"; tag: string; paise: number }): Promise<number> {
  const owed = await tx.query<{ id: string; amount: string; paid: string }>(
    `SELECT ch.id, ch.amount_paise::text AS amount, ${PAID_ON_CHARGE}::text AS paid FROM charges ch
     WHERE ch.tenancy_id = $1 AND ch.category = 'rent' AND ch.status <> 'waived' AND ch.amount_paise > ${PAID_ON_CHARGE} ORDER BY ch.period_key`,
    [input.tenancyId]
  );
  let rest = input.paise;
  const shares = owed.rows.flatMap((c) => {
    const take = Math.min(rest, Number(c.amount) - Number(c.paid));
    rest -= take;
    return take > 0 ? [{ ...c, take }] : [];
  });
  const used = input.paise - rest;
  if (used === 0) return 0;
  const pay = await tx.query<{ id: string }>(
    `INSERT INTO payments (tenancy_id, provider, provider_txn_ref, amount_paise, reconciliation_status, reconciled_by, reconciled_at)
     VALUES ($1, $2, $3, $4, 'reconciled', $5, NOW()) RETURNING id`,
    [input.tenancyId, input.provider, `${input.tag}:${randomUUID()}`, used, input.actorAccountId]
  );
  for (const s of shares) {
    await tx.query(`INSERT INTO payment_allocations (payment_id, charge_id, allocated_paise) VALUES ($1, $2, $3)`, [pay.rows[0].id, s.id, s.take]);
    await tx.query(`UPDATE charges SET status = $2, version = version + 1, updated_at = NOW() WHERE id = $1`, [s.id, Number(s.paid) + s.take >= Number(s.amount) ? "paid" : "partial"]);
  }
  await tx.query(
    `INSERT INTO ledger_entries (source_type, source_id, property_id, tenancy_id, account_code, direction, amount_paise, created_by)
     VALUES ('payment', $1, $2, $3, 'rent_collected', 'credit', $4, $5)`,
    [pay.rows[0].id, input.propertyId, input.tenancyId, used, input.actorAccountId]
  );
  return used;
}

/** Staff write down a repair the tenant paid for. Any job still open for it ends, and the owner is asked. */
export async function recordTenantBill(db: DbClient, input: { requestId: string; amountPaise: number; billNumber: string; actorAccountId: string; correlationId: string }): Promise<void> {
  await db.transaction(async (tx) => {
    // A bill the owner said no to can be entered again, so a typing slip is not the end of it.
    const req = await tx.query<{ property_id: string; tenancy_id: string | null; status: string; liability: string | null }>(
      `SELECT property_id, tenancy_id, status, liability FROM service_requests s WHERE id = $1 AND (status NOT IN ('closed', 'cancelled')
         OR (status = 'cancelled' AND EXISTS (SELECT 1 FROM tenant_bills b WHERE b.request_id = s.id AND b.status = 'declined')
           AND NOT EXISTS (SELECT 1 FROM tenant_bills b WHERE b.request_id = s.id AND b.status <> 'declined'))) FOR UPDATE`,
      [input.requestId]
    );
    const r = req.rows[0];
    if (!r?.tenancy_id) throw new Error("NOT_OPEN");
    // Only the owner's cost can come off the owner's rent.
    if (r.liability && r.liability !== "owner") throw new Error("TENANT_BILL_NOT_OWNERS");
    if (r.status !== "cancelled") await cancelServiceRequest(tx, { ...input, reason: "The tenant paid for this repair." });
    const made = await tx.query<{ id: string }>(
      `INSERT INTO tenant_bills (request_id, tenancy_id, property_id, amount_paise, bill_number, created_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [input.requestId, r.tenancy_id, r.property_id, input.amountPaise, input.billNumber, input.actorAccountId]
    );
    await recordAudit(tx, {
      actorAccountId: input.actorAccountId, scopeType: "tenancy", scopeId: r.tenancy_id, entityType: "tenant_bill", entityId: made.rows[0].id,
      action: "tenant_bill.sent_to_owner", correlationId: input.correlationId, metadata: { amountPaise: input.amountPaise },
    });
  });
}

/**
 * Takes approved bills off the rent owed. What is left waits for the next month's rent.
 * After the tenant has left, what is left is given back with the deposit.
 */
export async function settleTenantBills(tx: DbClient, actor: Actor & { tenancyId: string }): Promise<void> {
  // Lock first and add up second: a second run waiting on the lock must see what the first one applied.
  await tx.query(`SELECT id FROM tenant_bills WHERE tenancy_id = $1 AND status = 'approved' FOR UPDATE`, [actor.tenancyId]);
  const bills = await tx.query<{ id: string; property_id: string; status: string; left: string }>(
    `SELECT b.id, b.property_id, t.status, (b.amount_paise - COALESCE((SELECT SUM(p.amount_paise) FROM payments p
         WHERE p.provider = 'repair_credit' AND p.reconciliation_status = 'reconciled' AND p.provider_txn_ref LIKE b.id || ':%'), 0))::text AS left
     FROM tenant_bills b JOIN tenancies t ON t.id = b.tenancy_id WHERE b.tenancy_id = $1 AND b.status = 'approved' ORDER BY b.created_at`,
    [actor.tenancyId]
  );
  for (const b of bills.rows) {
    const left = Number(b.left);
    if (left <= 0) continue;
    const rest = left - (await creditRent(tx, { ...actor, propertyId: b.property_id, provider: "repair_credit", tag: b.id, paise: left }));
    if (rest === 0 || b.status !== "ended") continue;
    // ponytail: once the deposit is already given back, the rest stays on the bill for staff to pay by hand.
    const back = await tx.query(
      `UPDATE deposit_obligations SET refunded_paise = refunded_paise + $2::bigint, advance_due_back_paise = advance_due_back_paise + $2::bigint
       WHERE tenancy_id = $1 AND returned_at IS NULL RETURNING id`,
      [actor.tenancyId, rest]
    );
    if (back.rows[0]) await tx.query(`UPDATE tenant_bills SET status = 'paid_back' WHERE id = $1`, [b.id]);
  }
}
