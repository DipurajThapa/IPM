import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";
import type { StaffActor } from "@/lib/owner-onboarding";

export interface WaitingMessage { id: string; subject: string; body: string; full_name: string; phone: string | null; email: string | null; created_at: string }

/** Confirmations, reminders and follow-ups that still have to be sent by hand. */
export async function waitingMessages(db: DbClient): Promise<WaitingMessage[]> {
  const res = await db.query<WaitingMessage>(
    `SELECT c.id, c.subject, c.body_preview AS body, l.full_name, l.phone, l.email, c.created_at
     FROM communications c JOIN notification_deliveries nd ON nd.communication_id = c.id JOIN leads l ON l.id = c.lead_id
     WHERE nd.status = 'queued' ORDER BY c.created_at LIMIT 100`
  );
  return res.rows;
}

export async function settleMessage(db: DbClient, actor: StaffActor, input: { messageId: string; result: "delivered" | "suppressed" }): Promise<void> {
  await db.transaction(async (tx) => {
    const res = await tx.query(
      `UPDATE notification_deliveries SET status = $2, provider = 'staff', attempted_at = NOW(),
         delivered_at = CASE WHEN $2 = 'delivered' THEN NOW() END
       WHERE communication_id = $1 AND status = 'queued' RETURNING id`,
      [input.messageId, input.result]
    );
    if (!res.rows[0]) throw new Error("NOT_OPEN");
    await tx.query(`UPDATE outbox_events SET status = 'succeeded', processed_at = NOW() WHERE event_type = 'notification.send' AND entity_id = $1`, [input.messageId]);
    await recordAudit(tx, {
      actorAccountId: actor.accountId, actorRole: "admin", entityType: "communication", entityId: input.messageId,
      action: input.result === "delivered" ? "message.sent_by_staff" : "message.skipped", correlationId: actor.correlationId,
    });
  });
}
