import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";
import { SITE, siteUrl } from "@/config/site";

/**
 * Routine facts go out by themselves. A second or third chase for money, notice to leave and offers of flats wait for a
 * person, who can check first. Change the list here.
 */
export function goesByItself(templateKey: string, key: string): boolean {
  return templateKey.startsWith("visit_") || (templateKey === "your_turn" && !/^turn:(notice:|rent:[^:]+:(7|15)$)/.test(key));
}

/** The same rule for the database, so messages waiting for a person never crowd out the automatic ones. */
const BY_ITSELF = `(c.template_key LIKE 'visit%' OR (c.template_key = 'your_turn' AND c.idempotency_key !~ '^turn:(notice:|rent:[^:]+:(7|15)$)'))`;
// Something that sat for days may no longer be true, so a person looks at it first.
export const MAX_AGE_DAYS = 3;

// Anyone can type anything on the public forms, and names and repair descriptions are copied into messages. Text that
// reads like a link, other than to Ibhan itself, is for a person to check, so Ibhan never carries it to someone by itself.
const LINK = /https?:|\/\/|www[.。]|[\p{L}\p{N}-][.。]\p{L}{2,}/iu;
export function needsACheck(...texts: (string | null)[]): boolean {
  const own = siteUrl().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const text = texts.join("\n").normalize("NFKC").replace(/\p{Cf}/gu, "")
    .replace(new RegExp(`${own}(/\\S*)?(?=\\.?(\\s|$))`, "g"), "").replaceAll(SITE.email, "");
  return LINK.test(text);
}
/** The most emails one address gets by itself in a day, however many forms were filled in with it. */
const PER_ADDRESS_A_DAY = 5;
const ROUND = 20;

export const mailConnected = () => Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);

interface Due { id: string; subject: string; body: string; name: string | null; email: string; recent: number }

/** Sends the automatic messages by email. A failure stays on the staff list and is tried again next round. */
export async function sendAutomatic(db: DbClient): Promise<void> {
  if (!mailConnected()) return;
  const due = (await db.query<Due>(
    `SELECT c.id, c.subject, c.body_preview AS body, COALESCE(l.email, p.email) AS email, COALESCE(l.full_name, p.full_name) AS name,
       (SELECT COUNT(*)::int FROM notification_deliveries d2 JOIN communications c2 ON c2.id = d2.communication_id
          LEFT JOIN leads l2 ON l2.id = c2.lead_id LEFT JOIN persons p2 ON p2.id = c2.person_id
          WHERE d2.provider = 'email' AND d2.delivered_at > NOW() - INTERVAL '1 day' AND LOWER(COALESCE(l2.email, p2.email)) = LOWER(COALESCE(l.email, p.email))) AS recent
     FROM communications c JOIN notification_deliveries nd ON nd.communication_id = c.id
     LEFT JOIN leads l ON l.id = c.lead_id LEFT JOIN persons p ON p.id = c.person_id
     WHERE nd.status = 'queued' AND COALESCE(l.email, p.email) IS NOT NULL AND ${BY_ITSELF} AND c.created_at > NOW() - INTERVAL '${MAX_AGE_DAYS} days'
     ORDER BY nd.attempted_at NULLS FIRST, c.created_at`
  )).rows;
  // ponytail: reads every message of the last few days, so held ones never fill the round. Page it if that gets big.
  let tried = 0;
  const sent = new Map<string, number>();
  for (const m of due) {
    const to = m.email.toLowerCase();
    const count = sent.get(to) ?? m.recent;
    if (count >= PER_ADDRESS_A_DAY || needsACheck(m.subject, m.body, m.name)) continue;
    if (++tried > ROUND) return;
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      // The same key twice within a day sends one email, so two rounds at once are harmless.
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": m.id },
      body: JSON.stringify({ from: process.env.MAIL_FROM, to: [m.email], subject: m.subject, text: m.body }),
      signal: AbortSignal.timeout(5000),
    }).catch(() => null);
    if (!res?.ok) {
      await db.query(`UPDATE notification_deliveries SET attempted_at = NOW(), error_message = $2 WHERE communication_id = $1 AND status = 'queued'`, [m.id, `email failed: ${res?.status ?? "no answer"}`]);
      // One bad address must not stop the rest. The service being down stops the round.
      if (res && res.status < 500 && res.status !== 429) continue;
      return;
    }
    await db.query(`UPDATE notification_deliveries SET status = 'delivered', provider = 'email', attempted_at = NOW(), delivered_at = NOW(), error_message = NULL WHERE communication_id = $1 AND status = 'queued'`, [m.id]);
    await db.query(`UPDATE outbox_events SET status = 'succeeded', processed_at = NOW() WHERE event_type = 'notification.send' AND entity_id = $1`, [m.id]);
    sent.set(to, count + 1);
    await recordAudit(db, { entityType: "communication", entityId: m.id, action: "message.sent_automatically", correlationId: `mail:${m.id}` });
  }
}
