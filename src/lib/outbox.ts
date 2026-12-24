import type { DbClient } from "@/db/client";

export interface OutboxEnqueueInput {
  eventType: string;
  schemaVersion?: number;
  entityType: string;
  entityId: string;
  entityVersion?: number;
  correlationId: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
}

export interface OutboxRow {
  id: string;
  event_type: string;
  schema_version: number;
  entity_type: string;
  entity_id: string;
  entity_version: number;
  correlation_id: string;
  idempotency_key: string;
  payload_json: Record<string, unknown>;
  status: string;
  attempts: number;
}

export async function enqueueOutbox(db: DbClient, input: OutboxEnqueueInput): Promise<string | null> {
  const res = await db.query<{ id: string }>(
    `INSERT INTO outbox_events (
      event_type, schema_version, entity_type, entity_id, entity_version,
      correlation_id, idempotency_key, payload_json
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
    ON CONFLICT (idempotency_key) DO NOTHING
    RETURNING id`,
    [
      input.eventType,
      input.schemaVersion ?? 1,
      input.entityType,
      input.entityId,
      input.entityVersion ?? 1,
      input.correlationId,
      input.idempotencyKey,
      JSON.stringify(input.payload),
    ]
  );
  return res.rows[0]?.id ?? null;
}

export type OutboxHandler = (event: OutboxRow) => Promise<void>;

export async function processOutboxBatch(
  db: DbClient,
  handlers: Record<string, OutboxHandler>,
  options?: { limit?: number; maxAttempts?: number; onlyTypes?: string[] }
): Promise<{ succeeded: number; retried: number; quarantined: number }> {
  const limit = options?.limit ?? 20;
  const maxAttempts = options?.maxAttempts ?? 5;
  let succeeded = 0;
  let retried = 0;
  let quarantined = 0;

  const due = await db.query<OutboxRow>(
    `SELECT id, event_type, schema_version, entity_type, entity_id, entity_version,
            correlation_id, idempotency_key, payload_json, status, attempts
     FROM outbox_events
     WHERE status IN ('queued', 'retry_scheduled', 'processing') AND next_attempt_at <= NOW()
       AND ($2::text[] IS NULL OR event_type = ANY($2::text[]))
     ORDER BY occurred_at ASC
     LIMIT $1`,
    [limit, options?.onlyTypes ?? null]
  );

  for (const row of due.rows) {
    const handler = handlers[row.event_type];
    if (!handler) {
      await db.query(
        `UPDATE outbox_events
         SET status = 'failed_quarantined', attempts = attempts + 1, last_error = $2
         WHERE id = $1`,
        [row.id, `No handler registered for event_type=${row.event_type}`]
      );
      quarantined++;
      continue;
    }

    // Claim it for ten minutes. A second worker skips it, and a crash only delays it.
    const claim = await db.query(
      `UPDATE outbox_events SET status = 'processing', next_attempt_at = NOW() + INTERVAL '10 minutes'
       WHERE id = $1 AND next_attempt_at <= NOW() RETURNING id`,
      [row.id]
    );
    if (!claim.rows[0]) continue;

    try {
      await handler(row);
      await db.query(
        `UPDATE outbox_events SET status = 'succeeded', processed_at = NOW(), last_error = NULL WHERE id = $1`,
        [row.id]
      );
      succeeded++;
    } catch (err) {
      const nextAttempts = row.attempts + 1;
      const msg = err instanceof Error ? err.message : String(err);
      if (nextAttempts >= maxAttempts) {
        await db.query(
          `UPDATE outbox_events
           SET status = 'failed_quarantined', attempts = $2, last_error = $3
           WHERE id = $1`,
          [row.id, nextAttempts, msg]
        );
        quarantined++;
      } else {
        const backoffSec = Math.min(3600, Math.pow(2, nextAttempts) * 15);
        await db.query(
          `UPDATE outbox_events
           SET status = 'retry_scheduled',
               attempts = $2,
               last_error = $3,
               next_attempt_at = NOW() + ($4 || ' seconds')::interval
           WHERE id = $1`,
          [row.id, nextAttempts, msg, String(backoffSec)]
        );
        retried++;
      }
    }
  }

  return { succeeded, retried, quarantined };
}
