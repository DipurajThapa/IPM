import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, requireSession } from "@/lib/session-guard";
import { hasScopedAccess } from "@/lib/auth";
import { queueNotification } from "@/lib/notifications";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const createNotifSchema = z.object({
  personId: z.string().uuid().optional().nullable(),
  channel: z.enum(["in_app", "email", "whatsapp"]),
  purpose: z.string().min(2).max(80),
  templateKey: z.string().min(2).max(80),
  subject: z.string().min(2).max(160),
  bodyPreview: z.string().min(2).max(1000),
  idempotencyKey: z.string().min(4).max(128),
  optedOut: z.boolean().optional(),
});

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireSession();
    const isAdmin = await hasScopedAccess(db, session.accountId, ["admin"]);

    const res = isAdmin
      ? await db.query(
          `SELECT c.id, c.person_id, c.channel, c.purpose, c.subject, nd.status, nd.provider_ref, nd.error_message, c.created_at
           FROM communications c
           LEFT JOIN notification_deliveries nd ON nd.communication_id = c.id
           ORDER BY c.created_at DESC LIMIT 100`
        )
      : await db.query(
          `SELECT c.id, c.channel, c.purpose, c.subject, c.body_preview, nd.status, c.created_at
           FROM communications c
           LEFT JOIN notification_deliveries nd ON nd.communication_id = c.id
           WHERE c.person_id = $1
           ORDER BY c.created_at DESC LIMIT 50`,
          [session.personId]
        );

    return NextResponse.json({ notifications: res.rows, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db } = await requireAdmin();
    const body = await req.json();
    const parsed = createNotifSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid notification payload.");
    }

    const res = await queueNotification(db, {
      ...parsed.data,
      correlationId,
    });
    return NextResponse.json({ ...res, correlationId }, { status: res.suppressed ? 200 : 201 });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
