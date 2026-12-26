import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/session-guard";
import { runOutbox } from "@/lib/outbox-handlers";
import { getCorrelationId, jsonError } from "@/lib/api-helpers";

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db } = await requireAdmin();
    const [props, tenancies, openReqs, overdueReqs, overduePrev, outbox, arrears] = await Promise.all([
      db.query<{ total: string; occupied: string; ready: string }>(
        `SELECT COUNT(*)::text AS total,
                COUNT(*) FILTER (WHERE occupancy_status = 'occupied')::text AS occupied,
                COUNT(*) FILTER (WHERE occupancy_status = 'ready')::text AS ready
         FROM properties WHERE occupancy_status <> 'archived'`
      ),
      db.query<{ active: string }>(
        `SELECT COUNT(*)::text AS active FROM tenancies WHERE status = 'active'`
      ),
      db.query<{ open_count: string }>(
        `SELECT COUNT(*)::text AS open_count FROM service_requests WHERE status NOT IN ('closed', 'cancelled')`
      ),
      db.query<{ overdue_count: string }>(
        `SELECT COUNT(*)::text AS overdue_count FROM service_requests
         WHERE status NOT IN ('closed', 'cancelled') AND sla_due_at IS NOT NULL AND sla_due_at < NOW()`
      ),
      db.query<{ overdue_prev: string }>(
        `SELECT COUNT(*)::text AS overdue_prev FROM recurring_schedules
         WHERE status IN ('due', 'overdue') AND due_date < CURRENT_DATE`
      ),
      db.query(
        `SELECT id, event_type, entity_type, entity_id, status, attempts, last_error, occurred_at
         FROM outbox_events ORDER BY occurred_at DESC LIMIT 50`
      ),
      db.query<{ due_paise: string }>(
        `SELECT COALESCE(SUM(ch.amount_paise - COALESCE(
                  (SELECT SUM(pa.allocated_paise) FROM payment_allocations pa WHERE pa.charge_id = ch.id AND NOT pa.is_reversed), 0)), 0)::text AS due_paise
         FROM charges ch WHERE ch.status IN ('due', 'partial', 'overdue') AND ch.due_date < (NOW() AT TIME ZONE 'Asia/Kolkata')::date`
      ),
    ]);

    return NextResponse.json({
      kpis: {
        totalProperties: Number(props.rows[0]?.total ?? 0),
        occupiedProperties: Number(props.rows[0]?.occupied ?? 0),
        readyProperties: Number(props.rows[0]?.ready ?? 0),
        activeTenancies: Number(tenancies.rows[0]?.active ?? 0),
        openServiceRequests: Number(openReqs.rows[0]?.open_count ?? 0),
        overdueServiceRequests: Number(overdueReqs.rows[0]?.overdue_count ?? 0),
        overduePreventiveTasks: Number(overduePrev.rows[0]?.overdue_prev ?? 0),
        quarantinedOutbox: outbox.rows.filter((r) => r.status === "failed_quarantined").length,
        outstandingReceivablesPaise: Number(arrears.rows[0]?.due_paise ?? 0),
      },
      outbox: outbox.rows,
      correlationId,
    });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db } = await requireAdmin();
    return NextResponse.json({ ...(await runOutbox(db)), correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
