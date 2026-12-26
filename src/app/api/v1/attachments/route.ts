import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/session-guard";
import { canUseFiles, FILES_OF } from "@/lib/attachments";
import { hasScopedAccess } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { createVaultAdapterFromEnv, isWhatItSays, uploadPrivateDocument } from "@/lib/vault";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const MAX_FILES = 30;
const where = z.object({ of: z.enum(FILES_OF), id: z.string().uuid() });
const file = where.extend({ filename: z.string().min(1).max(200), mimeType: z.enum(["application/pdf", "image/jpeg", "image/png", "image/webp"]), contentBase64: z.string().min(1) });

const removal = z.object({ removeId: z.string().uuid() });

/** Taken off the screens, not destroyed. Only whoever added it, or staff. */
async function remove(removeId: string, correlationId: string) {
  const { db, session } = await requireSession();
  const doc = (await db.query<{ of: string; id: string; uploaded_by: string | null }>(
    `SELECT owner_entity_type AS of, owner_entity_id AS id, uploaded_by FROM documents WHERE id = $1 AND deleted_at IS NULL`, [removeId])).rows[0];
  const at = where.safeParse(doc);
  if (!at.success || !(await canUseFiles(db, session.accountId, at.data.of, at.data.id))) throw new ApiError(403, "FORBIDDEN", "You cannot remove this file.");
  const staff = await hasScopedAccess(db, session.accountId, ["admin"]);
  if (!staff && doc.uploaded_by !== session.accountId) throw new ApiError(403, "FORBIDDEN", "Only the person who added this file can remove it.");
  await db.query(`UPDATE documents SET deleted_at = NOW() WHERE id = $1`, [removeId]);
  await recordAudit(db, { actorAccountId: session.accountId, actorRole: staff ? "admin" : "user", entityType: "document", entityId: removeId, action: "document.removed", correlationId });
  return NextResponse.json({ ok: true, correlationId });
}

async function allowed(input: z.infer<typeof where>) {
  const { db, session } = await requireSession();
  if (!(await canUseFiles(db, session.accountId, input.of, input.id))) throw new ApiError(403, "FORBIDDEN", "You cannot open these files.");
  return { db, session };
}

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const query = new URL(req.url).searchParams;
    const parsed = where.safeParse({ of: query.get("of"), id: query.get("id") });
    if (!parsed.success) throw new ApiError(422, "VALIDATION_ERROR", "Unknown record.");
    const { db, session } = await allowed(parsed.data);
    const staff = await hasScopedAccess(db, session.accountId, ["admin"]);
    const res = await db.query(
      `SELECT id, original_filename AS name, created_at, ($3 OR uploaded_by = $4) AS mine FROM documents WHERE owner_entity_type = $1 AND owner_entity_id = $2 AND deleted_at IS NULL ORDER BY created_at`,
      [parsed.data.of, parsed.data.id, staff, session.accountId]
    );
    return NextResponse.json({ files: res.rows, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const body: unknown = await req.json();
    const gone = removal.safeParse(body);
    if (gone.success) return await remove(gone.data.removeId, correlationId);
    const parsed = file.safeParse(body);
    if (!parsed.success) throw new ApiError(422, "VALIDATION_ERROR", "Choose a photo or PDF.");
    const { of, id } = parsed.data;
    const { db, session } = await allowed(parsed.data);
    const held = await db.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM documents WHERE owner_entity_type = $1 AND owner_entity_id = $2 AND deleted_at IS NULL`, [of, id]);
    if (held.rows[0].n >= MAX_FILES) throw new Error("TOO_MANY_FILES");
    const bytes = Buffer.from(parsed.data.contentBase64, "base64");
    if (!isWhatItSays(parsed.data.mimeType, bytes)) throw new Error("NOT_THAT_FILE");
    const res = await uploadPrivateDocument(db, createVaultAdapterFromEnv(), {
      classification: "general", ownerEntityType: of, ownerEntityId: id, originalFilename: parsed.data.filename,
      mimeType: parsed.data.mimeType, bytes, uploadedByAccountId: session.accountId, correlationId,
    });
    return NextResponse.json({ documentId: res.documentId, correlationId }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && (err.message === "UNSUPPORTED_FILE_TYPE" || err.message === "INVALID_FILE_SIZE")) {
      return jsonError(new ApiError(422, err.message, "Send a photo or PDF under 10 MB."), correlationId);
    }
    return jsonError(err, correlationId);
  }
}
