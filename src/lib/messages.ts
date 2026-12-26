import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";
import { goesByItself, mailConnected, MAX_AGE_DAYS, needsACheck } from "@/lib/mail";
import type { StaffActor } from "@/lib/owner-onboarding";

export interface WaitingMessage { id: string; subject: string; body: string; full_name: string; phone: string | null; email: string | null; created_at: string; automatic: boolean; note: string }

/** Confirmations, reminders and follow-ups that still have to be sent by hand. */
export async function waitingMessages(db: DbClient): Promise<WaitingMessage[]> {
  const res = await db.query<WaitingMessage & { template_key: string; idempotency_key: string; error: string | null }>(
    `SELECT c.id, c.subject, c.body_preview AS body, COALESCE(l.full_name, p.full_name) AS full_name,
            COALESCE(l.phone, p.phone) AS phone, COALESCE(l.email, p.email) AS email, c.created_at,
            c.template_key, c.idempotency_key, nd.error_message AS error
     FROM communications c JOIN notification_deliveries nd ON nd.communication_id = c.id
     LEFT JOIN leads l ON l.id = c.lead_id LEFT JOIN persons p ON p.id = c.person_id
     WHERE nd.status = 'queued' AND (l.id IS NOT NULL OR p.id IS NOT NULL) ORDER BY c.created_at LIMIT 100`
  );
  const connected = mailConnected();
  return res.rows.map(({ template_key, idempotency_key, error, ...m }) => {
    const automatic = goesByItself(template_key, idempotency_key);
    const note = !automatic ? "You decide when this goes"
      : !connected ? "Goes by itself once email is connected"
      : !m.email ? "No email address, so send it yourself"
      : needsACheck(m.subject, m.body, m.full_name) ? "It has something that looks like a link. Check it, then send it yourself"
      : Date.now() - new Date(m.created_at).getTime() > MAX_AGE_DAYS * 86_400_000 ? "Too old to send by itself. Check it, then send it yourself"
      : error ? "The email did not go. It is tried again, or send it yourself" : "Going by email now";
    return { ...m, automatic, note };
  });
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
