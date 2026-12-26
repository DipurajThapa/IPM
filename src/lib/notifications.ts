import crypto from "crypto";
import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";
import { enqueueOutbox, type OutboxRow } from "@/lib/outbox";

export interface NotificationAdapter {
  send(input: {
    channel: "in_app" | "email" | "whatsapp";
    recipientPersonId: string | null;
    subject: string;
    bodyPreview: string;
  }): Promise<{ providerRef: string }>;
}

export class MockNotificationAdapter implements NotificationAdapter {
  public failNext = false;
  public readonly sent: { channel: string; subject: string; providerRef: string }[] = [];

  async send(input: {
    channel: "in_app" | "email" | "whatsapp";
    recipientPersonId: string | null;
    subject: string;
    bodyPreview: string;
  }): Promise<{ providerRef: string }> {
    if (this.failNext) {
      throw new Error("COMMS_PROVIDER_UNAVAILABLE");
    }
    const providerRef = `msg_${crypto.randomUUID().slice(0, 12)}`;
    this.sent.push({ channel: input.channel, subject: input.subject, providerRef });
    return { providerRef };
  }
}

export async function queueNotification(
  db: DbClient,
  input: {
    personId?: string | null;
    leadId?: string | null;
    channel: "in_app" | "email" | "whatsapp";
    purpose: string;
    templateKey: string;
    subject: string;
    bodyPreview: string;
    consentVerified?: boolean;
    optedOut?: boolean;
    idempotencyKey: string;
    correlationId: string;
  }
): Promise<{ communicationId: string | null; suppressed: boolean }> {
  if (input.optedOut || input.consentVerified === false) {
    return { communicationId: null, suppressed: true };
  }

  return db.transaction(async (tx) => {
    const existing = await tx.query<{ id: string }>(
      `SELECT id FROM communications WHERE idempotency_key = $1 LIMIT 1`,
      [input.idempotencyKey]
    );
    if (existing.rows[0]) {
      // Taken off the list because it stopped being true. True again, so it goes back. A staff "skip" stays skipped.
      await tx.query(
        `UPDATE notification_deliveries SET status = 'queued', error_message = NULL
         WHERE communication_id = $1 AND status = 'suppressed' AND error_message = 'withdrawn' RETURNING id`,
        [existing.rows[0].id]
      );
      // Not sent yet, so it says what is true now: the amount owed may have changed.
      await tx.query(
        `UPDATE communications SET body_preview = $2 WHERE id = $1 AND EXISTS (SELECT 1 FROM notification_deliveries WHERE communication_id = $1 AND status = 'queued')`,
        [existing.rows[0].id, input.bodyPreview]
      );
      return { communicationId: existing.rows[0].id, suppressed: false };
    }

    const ins = await tx.query<{ id: string }>(
      `INSERT INTO communications (
        person_id, channel, purpose, template_key, subject, body_preview,
        consent_verified, opted_out, correlation_id, idempotency_key, lead_id
      ) VALUES ($1, $2, $3, $4, $5, $6, TRUE, FALSE, $7, $8, $9)
      RETURNING id`,
      [
        input.personId ?? null,
        input.channel,
        input.purpose,
        input.templateKey,
        input.subject,
        input.bodyPreview,
        input.correlationId,
        input.idempotencyKey,
        input.leadId ?? null,
      ]
    );
    const commId = ins.rows[0].id;

    await tx.query(
      `INSERT INTO notification_deliveries (communication_id, status) VALUES ($1, 'queued')`,
      [commId]
    );

    await enqueueOutbox(tx, {
      eventType: "notification.send",
      entityType: "communication",
      entityId: commId,
      correlationId: input.correlationId,
      idempotencyKey: `notif:${input.idempotencyKey}`,
      payload: {
        communicationId: commId,
        channel: input.channel,
        personId: input.personId ?? null,
        subject: input.subject,
        bodyPreview: input.bodyPreview,
      },
    });

    await recordAudit(tx, {
      entityType: "communication",
      entityId: commId,
      action: "notification.queued",
      correlationId: input.correlationId,
      metadata: { channel: input.channel, purpose: input.purpose },
    });

    return { communicationId: commId, suppressed: false };
  });
}

export function createNotificationOutboxHandler(db: DbClient, adapter: NotificationAdapter) {
  return async (event: OutboxRow): Promise<void> => {
    const p = event.payload_json as {
      communicationId: string;
      channel: "in_app" | "email" | "whatsapp";
      personId: string | null;
      subject: string;
      bodyPreview: string;
    };

    try {
      const res = await adapter.send({
        channel: p.channel,
        recipientPersonId: p.personId,
        subject: p.subject,
        bodyPreview: p.bodyPreview,
      });

      await db.query(
        `UPDATE notification_deliveries
         SET status = 'delivered', provider_ref = $2, attempted_at = NOW(), delivered_at = NOW(), error_message = NULL
         WHERE communication_id = $1`,
        [p.communicationId, res.providerRef]
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await db.query(
        `UPDATE notification_deliveries
         SET status = 'failed', attempted_at = NOW(), error_message = $2
         WHERE communication_id = $1`,
        [p.communicationId, msg]
      );
      throw err;
    }
  };
}
