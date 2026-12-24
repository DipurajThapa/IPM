import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/session-guard";
import { processOutboxBatch } from "@/lib/outbox";
import { createZohoAdapterFromEnv, createZohoLeadSyncHandler } from "@/lib/integrations/zoho-crm";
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
        `SELECT COALESCE(SUM(amount_paise), 0)::text AS due_paise
         FROM charges WHERE status IN ('due', 'partial', 'overdue')`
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
    const { adapter, mode } = createZohoAdapterFromEnv();
    const result = await processOutboxBatch(db, {
      "lead.created": createZohoLeadSyncHandler(db, adapter),
    });
    return NextResponse.json({ ...result, crmMode: mode, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
