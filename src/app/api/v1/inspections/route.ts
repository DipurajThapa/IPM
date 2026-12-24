import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/session-guard";
import {
  addInspectionItem,
  completeInspectionAndAssessReadiness,
  createInspection,
} from "@/lib/rentals";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    propertyId: z.string().uuid(),
    tenancyId: z.string().uuid().optional().nullable(),
    inspectionType: z.enum(["readiness", "move_in", "move_out", "preventive"]),
    items: z
      .array(
        z.object({
          roomOrAsset: z.string().min(1),
          conditionRating: z.enum(["good", "fair", "defect", "urgent_defect"]),
          notes: z.string().optional(),
        })
      )
      .optional(),
    completeImmediately: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("complete"),
    inspectionId: z.string().uuid(),
  }),
]);

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db } = await requireAdmin();
    const res = await db.query(
      `SELECT i.*, p.private_unit_ref, c.name AS complex_name
       FROM inspections i
       JOIN properties p ON p.id = i.property_id
       JOIN complexes c ON c.id = p.complex_id
       ORDER BY i.created_at DESC LIMIT 100`
    );
    return NextResponse.json({ inspections: res.rows, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireAdmin();
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid inspection payload.");
    }

    if (parsed.data.action === "create") {
      const { inspectionId } = await createInspection(db, {
        propertyId: parsed.data.propertyId,
        tenancyId: parsed.data.tenancyId,
        inspectionType: parsed.data.inspectionType,
        inspectorAccountId: session.accountId,
        correlationId,
      });

      if (parsed.data.items) {
        for (const item of parsed.data.items) {
          await addInspectionItem(db, { inspectionId, ...item });
        }
      }

      let readinessStatus: string | undefined;
      if (parsed.data.completeImmediately) {
        const res = await completeInspectionAndAssessReadiness(db, {
          inspectionId,
          actorAccountId: session.accountId,
          correlationId,
        });
        readinessStatus = res.readinessStatus;
      }

      return NextResponse.json({ inspectionId, readinessStatus, correlationId }, { status: 201 });
    }

    const res = await completeInspectionAndAssessReadiness(db, {
      inspectionId: parsed.data.inspectionId,
      actorAccountId: session.accountId,
      correlationId,
    });
    return NextResponse.json({ ...res, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
