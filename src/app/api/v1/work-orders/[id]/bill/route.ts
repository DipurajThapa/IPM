import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAnyRole } from "@/lib/session-guard";
import { createVaultAdapterFromEnv, isWhatItSays, uploadPrivateDocument } from "@/lib/vault";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const schema = z.object({ filename: z.string().min(1).max(200), mimeType: z.string().min(3).max(100), contentBase64: z.string().min(1) });

/** A repairer sends the bill for their own firm's approved job. */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const correlationId = getCorrelationId(req);
  try {
    const { id } = await context.params;
    const { db, session } = await requireAnyRole(["vendor_manager"]);
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success || !z.string().uuid().safeParse(id).success) throw new ApiError(422, "VALIDATION_ERROR", "Choose the bill as a photo or PDF.");
    const mine = await db.query(
      `SELECT 1 FROM work_orders wo JOIN vendors v ON v.id = wo.vendor_id
       JOIN role_grants rg ON rg.account_id = $2 AND rg.role = 'vendor_manager' AND rg.revoked_at IS NULL AND (rg.effective_until IS NULL OR rg.effective_until > NOW())
        AND ((rg.scope_type = 'organisation' AND rg.scope_id = v.organisation_id) OR (rg.scope_type = 'work_order' AND rg.scope_id = wo.id))
       WHERE wo.id = $1 AND wo.status NOT IN ('cancelled', 'declined') AND EXISTS (SELECT 1 FROM quotes q WHERE q.work_order_id = wo.id AND q.status = 'approved')`,
      [id, session.accountId]
    );
    if (!mine.rows[0]) throw new ApiError(403, "FORBIDDEN", "You cannot send a bill for this job.");
    const bytes = Buffer.from(parsed.data.contentBase64, "base64");
    if (!isWhatItSays(parsed.data.mimeType, bytes)) throw new Error("NOT_THAT_FILE");
    const res = await uploadPrivateDocument(db, createVaultAdapterFromEnv(), {
      classification: "invoice", ownerEntityType: "work_order", ownerEntityId: id, originalFilename: parsed.data.filename,
      mimeType: parsed.data.mimeType, bytes, uploadedByAccountId: session.accountId, correlationId,
    });
    return NextResponse.json({ documentId: res.documentId, correlationId }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && (err.message === "UNSUPPORTED_FILE_TYPE" || err.message === "INVALID_FILE_SIZE")) {
      return jsonError(new ApiError(422, err.message, "Send a photo or PDF that is not too large."), correlationId);
    }
    return jsonError(err, correlationId);
  }
}
