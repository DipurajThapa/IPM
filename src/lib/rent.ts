import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";
import { todayInIndia } from "@/lib/dates";
import { generateRentCharge } from "@/lib/tenancy-finance";
import { settleTenantBills } from "@/lib/tenant-bills";

interface Actor { actorAccountId: string | null; correlationId: string }
interface Terms { start: string; end: string; rentPaise: number; dueDay: number; changes: { from: string; rentPaise: number }[] }

/** The rent in force today. An approved renewal changes it only from its own first day. Needs the tenancy as `t`. */
export const CURRENT_RENT = `COALESCE((SELECT r.new_rent_paise FROM tenancy_renewals r WHERE r.tenancy_id = t.id AND r.status = 'approved'
  AND r.starts_on <= (NOW() AT TIME ZONE 'Asia/Kolkata')::date ORDER BY r.starts_on DESC LIMIT 1), t.monthly_rent_paise)`;

/** A month's rent, by the day when the tenancy starts, ends or changes rent inside it. A part first month is due on the first day. */
export function rentForMonth(t: Terms, periodKey: string): { amountPaise: number; dueDate: string } {
  const [year, month] = periodKey.split("-").map(Number);
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const days = Array.from({ length }, (_, i) => `${periodKey}-${String(i + 1).padStart(2, "0")}`).filter((d) => d >= t.start && d <= t.end);
  if (days.length === 0) throw new Error("MONTH_OUTSIDE_TENANCY");
  const rentOn = (d: string) => t.changes.findLast((c) => c.from <= d)?.rentPaise ?? t.rentPaise;
  const total = days.reduce((sum, d) => sum + rentOn(d), 0);
  const startsPartWay = days[0] === t.start && !t.start.endsWith("-01");
  // A part month is asked for in whole rupees, so it can be paid exactly.
  const amountPaise = days.length < length ? Math.round(total / length / 100) * 100 : Math.round(total / length);
  return { amountPaise, dueDate: startsPartWay ? t.start : `${periodKey}-${String(t.dueDay).padStart(2, "0")}` };
}

async function loadTerms(tx: DbClient, tenancyId: string): Promise<Terms & { propertyId: string; status: string }> {
  const res = await tx.query<{ property_id: string; status: string; start: string; end: string; rent: string; due_day: number }>(
    `SELECT property_id, status, start_date::text AS start, end_date::text AS end, monthly_rent_paise::text AS rent, rent_due_day AS due_day
     FROM tenancies WHERE id = $1 AND status IN ('active', 'notice', 'ended') FOR UPDATE`,
    [tenancyId]
  );
  const t = res.rows[0];
  if (!t) throw new Error("NOT_OPEN");
  const changes = await tx.query<{ from: string; rent: string }>(
    `SELECT starts_on::text AS from, new_rent_paise::text AS rent FROM tenancy_renewals WHERE tenancy_id = $1 AND status = 'approved' ORDER BY starts_on`,
    [tenancyId]
  );
  return {
    propertyId: t.property_id, status: t.status, start: t.start, end: t.end, rentPaise: Number(t.rent), dueDay: t.due_day,
    changes: changes.rows.map((c) => ({ from: c.from, rentPaise: Number(c.rent) })),
  };
}

/** Writes down the rent for one month, once. After a tenant has left only months already written down can be paid. */
export async function chargeRent(db: DbClient, input: Actor & { tenancyId: string; periodKey: string }): Promise<{ chargeId: string; propertyId: string; created: boolean }> {
  return db.transaction(async (tx) => {
    const terms = await loadTerms(tx, input.tenancyId);
    const old = await tx.query<{ id: string; amount: string; status: string }>(
      `SELECT id, amount_paise::text AS amount, status FROM charges WHERE tenancy_id = $1 AND period_key = $2 AND category = 'rent'`,
      [input.tenancyId, input.periodKey]
    );
    const found = old.rows[0];
    if (terms.status === "ended") {
      if (!found) throw new Error("MONTH_OUTSIDE_TENANCY");
      return { chargeId: found.id, propertyId: terms.propertyId, created: false };
    }
    const due = rentForMonth(terms, input.periodKey);
    if (found) {
      // A renewal can add days to a month that was charged as the last, shorter one.
      if (found.status !== "waived" && due.amountPaise > Number(found.amount)) await raiseCharge(tx, input, { id: found.id, propertyId: terms.propertyId, from: Number(found.amount), to: due.amountPaise });
      return { chargeId: found.id, propertyId: terms.propertyId, created: false };
    }
    const made = await generateRentCharge(tx, { ...input, ...due, propertyId: terms.propertyId });
    return { ...made, propertyId: terms.propertyId };
  });
}

async function raiseCharge(tx: DbClient, input: Actor & { tenancyId: string }, c: { id: string; propertyId: string; from: number; to: number }): Promise<void> {
  await tx.query(
    `UPDATE charges SET amount_paise = $2::bigint, status = CASE WHEN status = 'paid' THEN 'partial' ELSE status END, version = version + 1, updated_at = NOW() WHERE id = $1`,
    [c.id, c.to]
  );
  await tx.query(
    `INSERT INTO ledger_entries (source_type, source_id, property_id, tenancy_id, account_code, direction, amount_paise, created_by)
     VALUES ('charge', $1, $2, $3, 'receivable_rent', 'debit', $4, $5)`,
    [c.id, c.propertyId, input.tenancyId, c.to - c.from, input.actorAccountId]
  );
  await recordAudit(tx, {
    actorAccountId: input.actorAccountId, scopeType: "tenancy", scopeId: input.tenancyId, entityType: "charge", entityId: c.id,
    action: "charge.raised_after_renewal", correlationId: input.correlationId, metadata: { from: c.from, to: c.to },
  });
}

/** Writes down every month from the day Ibhan began looking after the tenancy up to today that is still missing. */
export async function chargeMonthsOwed(db: DbClient, tenancyId?: string): Promise<void> {
  const due = await db.query<{ id: string; month: string }>(
    `SELECT t.id, TO_CHAR(m, 'YYYY-MM') AS month
     FROM tenancies t
     LEFT JOIN management_agreements ma ON ma.property_id = t.property_id AND ma.status = 'active'
     CROSS JOIN LATERAL generate_series(
       date_trunc('month', GREATEST(t.start_date, (ma.effective_from AT TIME ZONE 'Asia/Kolkata')::date)::timestamp),
       LEAST(t.end_date, (NOW() AT TIME ZONE 'Asia/Kolkata')::date)::timestamp, interval '1 month') AS m
     WHERE t.status IN ('active', 'notice') AND t.start_date <= (NOW() AT TIME ZONE 'Asia/Kolkata')::date AND ($1::uuid IS NULL OR t.id = $1::uuid)
       AND NOT EXISTS (SELECT 1 FROM charges ch WHERE ch.tenancy_id = t.id AND ch.category = 'rent' AND ch.period_key = TO_CHAR(m, 'YYYY-MM'))
     ORDER BY m`,
    [tenancyId ?? null]
  );
  for (const t of due.rows) await chargeRent(db, { tenancyId: t.id, periodKey: t.month, actorAccountId: null, correlationId: `rent-due:${t.id}:${t.month}` });
  // A month newly written down may be covered by a repair the tenant already paid for.
  const credit = await db.query<{ id: string }>(`SELECT DISTINCT tenancy_id AS id FROM tenant_bills WHERE status = 'approved' AND ($1::uuid IS NULL OR tenancy_id = $1::uuid)`, [tenancyId ?? null]);
  for (const t of credit.rows) await db.transaction((tx) => settleTenantBills(tx, { tenancyId: t.id, actorAccountId: null, correlationId: `rent-credit:${t.id}` }));
}

/**
 * The tenant has left: the month they left in is charged by the day, later months not at all.
 * Returns the rent paid beyond that: whole months ahead go back to the tenant, and the unused days
 * of the month they left in go back only if the owner says so.
 */
export async function settleLeavingMonth(tx: DbClient, input: Actor & { tenancyId: string; leftOn: string }): Promise<{ ahead: number; unused: number }> {
  const terms = await loadTerms(tx, input.tenancyId);
  const leftMonth = input.leftOn.slice(0, 7);
  const later = await tx.query<{ id: string; period_key: string; amount: string; paid: string; repaired: string }>(
    `SELECT ch.id, ch.period_key, ch.amount_paise::text AS amount,
            COALESCE((SELECT SUM(pa.allocated_paise) FROM payment_allocations pa WHERE pa.charge_id = ch.id AND NOT pa.is_reversed), 0)::text AS paid,
            COALESCE((SELECT SUM(pa.allocated_paise) FROM payment_allocations pa JOIN payments pm ON pm.id = pa.payment_id
              WHERE pa.charge_id = ch.id AND NOT pa.is_reversed AND pm.provider = 'repair_credit'), 0)::text AS repaired
     FROM charges ch WHERE ch.tenancy_id = $1 AND ch.category = 'rent' AND ch.period_key >= $2 AND ch.status <> 'waived'`,
    [input.tenancyId, leftMonth]
  );
  let ahead = 0;
  let unused = 0;
  for (const c of later.rows) {
    const [amount, paid] = [Number(c.amount), Number(c.paid)];
    const due = c.period_key === leftMonth && terms.start <= todayInIndia() ? rentForMonth(terms, leftMonth).amountPaise : 0;
    // What a repair the tenant paid for covered is their own money, so it goes back without asking.
    const over = Math.max(paid - due, 0);
    const theirs = c.period_key === leftMonth && terms.start <= todayInIndia() ? Math.min(over, Number(c.repaired)) : over;
    ahead += theirs;
    unused += over - theirs;
    const owed = Math.max(due, paid);
    if (owed >= amount) continue;
    // A month nobody owes anything for is marked waived, because a charge cannot be zero.
    await tx.query(
      `UPDATE charges SET amount_paise = $2::bigint, status = $3, version = version + 1, updated_at = NOW() WHERE id = $1`,
      [c.id, owed || amount, owed === 0 ? "waived" : paid >= owed ? "paid" : paid > 0 ? "partial" : "due"]
    );
    await tx.query(
      `INSERT INTO ledger_entries (source_type, source_id, property_id, tenancy_id, account_code, direction, amount_paise, created_by)
       VALUES ('charge', $1, $2, $3, 'receivable_rent', 'credit', $4, $5)`,
      [c.id, terms.propertyId, input.tenancyId, amount - owed, input.actorAccountId]
    );
    await recordAudit(tx, {
      actorAccountId: input.actorAccountId, scopeType: "tenancy", scopeId: input.tenancyId, entityType: "charge", entityId: c.id,
      action: "charge.lowered_after_leaving", correlationId: input.correlationId, metadata: { from: amount, to: owed },
    });
  }
  return { ahead, unused };
}

/** Asks the owner about a renewal. Nothing about the tenancy changes until they say yes. */
export async function proposeRenewal(
  db: DbClient,
  input: { tenancyId: string; newEndDate: string; newMonthlyRentPaise: number; actorAccountId: string; correlationId: string }
): Promise<{ renewalId: string }> {
  return db.transaction(async (tx) => {
    const terms = await loadTerms(tx, input.tenancyId);
    if (terms.status === "ended") throw new Error("TENANCY_NOT_ACTIVE");
    if (terms.status === "notice") throw new Error("TENANCY_ON_NOTICE");
    if (input.newEndDate <= terms.end) throw new Error("RENEWAL_END_DATE_MUST_EXTEND_TERM");
    await tx.query(`UPDATE tenancy_renewals SET status = 'replaced' WHERE tenancy_id = $1 AND status = 'waiting'`, [input.tenancyId]);
    const made = await tx.query<{ id: string }>(
      `INSERT INTO tenancy_renewals (tenancy_id, starts_on, new_end_date, new_rent_paise, created_by)
       VALUES ($1, $2::date + 1, $3::date, $4, $5) RETURNING id`,
      [input.tenancyId, terms.end, input.newEndDate, input.newMonthlyRentPaise, input.actorAccountId]
    );
    await recordAudit(tx, {
      actorAccountId: input.actorAccountId, actorRole: "admin", scopeType: "property", scopeId: terms.propertyId, entityType: "renewal",
      entityId: made.rows[0].id, action: "renewal.sent_to_owner", correlationId: input.correlationId,
    });
    return { renewalId: made.rows[0].id };
  });
}

/** The owner said yes: the agreement runs on, and the new rent starts the day after the old one ends. */
export async function applyRenewal(tx: DbClient, renewalId: string, actor: Actor): Promise<void> {
  const res = await tx.query<{ id: string; month: string; charged: boolean }>(
    `UPDATE tenancies t SET end_date = r.new_end_date, status = 'active', version = t.version + 1, updated_at = NOW()
     FROM tenancy_renewals r
     WHERE r.id = $1 AND t.id = r.tenancy_id AND t.status = 'active' AND t.end_date = r.starts_on - 1
     RETURNING t.id, TO_CHAR(r.starts_on, 'YYYY-MM') AS month,
       EXISTS (SELECT 1 FROM charges ch WHERE ch.tenancy_id = t.id AND ch.category = 'rent' AND ch.period_key = TO_CHAR(r.starts_on, 'YYYY-MM')) AS charged`,
    [renewalId]
  );
  const t = res.rows[0];
  if (!t) throw new Error("NOT_OPEN");
  if (t.charged) await chargeRent(tx, { ...actor, tenancyId: t.id, periodKey: t.month });
  // A yes that comes late leaves months already lived in with no rent written down.
  await chargeMonthsOwed(tx, t.id);
}
