import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, requireSession } from "@/lib/session-guard";
import { hasScopedAccess } from "@/lib/auth";
import { createVerificationCase, decideVerificationCase } from "@/lib/rentals";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    subjectType: z.enum(["applicant", "owner", "vendor"]),
    subjectId: z.string().uuid(),
    checkType: z.string().min(2).max(80),
    consentRecorded: z.literal(true),
    evidenceDocumentId: z.string().uuid().optional().nullable(),
    expiresInDays: z.number().int().positive().max(365).optional(),
  }),
  z.object({
    action: z.literal("decide"),
    caseId: z.string().uuid(),
    decision: z.enum(["passed", "failed"]),
    notes: z.string().optional(),
  }),
]);

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireSession();
    const isAdmin = await hasScopedAccess(db, session.accountId, ["admin"]);

    if (isAdmin) {
      const res = await db.query(
        `SELECT id, subject_type, subject_id, check_type, consent_recorded, status,
                evidence_document_id, expires_at, created_at
         FROM verification_cases ORDER BY created_at DESC LIMIT 100`
      );
      return NextResponse.json({ cases: res.rows, correlationId });
    }

    // T08: Applicant/subject sees own status ONLY (raw evidence_document_id redacted for non-admin)
    const res = await db.query(
      `SELECT id, subject_type, subject_id, check_type, status, expires_at, created_at
       FROM verification_cases
       WHERE subject_id = $1
       ORDER BY created_at DESC`,
      [session.personId]
    );
    return NextResponse.json({ cases: res.rows, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireAdmin();
    const body = await req.json();
    const parsed = postSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid verification payload.");
    }

    if (parsed.data.action === "create") {
      const res = await createVerificationCase(db, {
        ...parsed.data,
        actorAccountId: session.accountId,
        correlationId,
      });
      return NextResponse.json({ ...res, correlationId }, { status: 201 });
    }

    await decideVerificationCase(db, {
      caseId: parsed.data.caseId,
      decision: parsed.data.decision,
      verifierAccountId: session.accountId,
      notes: parsed.data.notes,
      correlationId,
    });
    return NextResponse.json({ ok: true, correlationId });
  } catch (err) {
    if (err instanceof Error && err.message === "VERIFICATION_EXPIRED") {
      return jsonError(new ApiError(422, "VERIFICATION_EXPIRED", "Expired verification case cannot pass."), correlationId);
    }
    return jsonError(err, correlationId);
  }
}
