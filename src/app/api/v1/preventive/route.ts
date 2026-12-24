import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/session-guard";
import {
  completePreventiveTask,
  createPreventiveTask,
  markOverduePreventiveTasks,
} from "@/lib/service-ops";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    propertyId: z.string().uuid(),
    taskType: z.string().min(2).max(80),
    periodKey: z.string().min(4).max(40),
    dueDate: z.string().min(8),
  }),
  z.object({
    action: z.literal("complete"),
    taskId: z.string().uuid(),
    linkedInspectionId: z.string().uuid().optional().nullable(),
  }),
  z.object({
    action: z.literal("scan_overdue"),
  }),
]);

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db } = await requireAdmin();
    const res = await db.query(
      `SELECT rs.*, c.name AS complex_name, p.private_unit_ref
       FROM recurring_schedules rs
       JOIN properties p ON p.id = rs.property_id
       JOIN complexes c ON c.id = p.complex_id
       ORDER BY rs.due_date ASC LIMIT 100`
    );
    return NextResponse.json({ tasks: res.rows, correlationId });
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
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid preventive task payload.");
    }

    if (parsed.data.action === "create") {
      const res = await createPreventiveTask(db, parsed.data);
      return NextResponse.json({ ...res, correlationId }, { status: res.created ? 201 : 200 });
    }
    if (parsed.data.action === "complete") {
      await completePreventiveTask(db, {
        taskId: parsed.data.taskId,
        linkedInspectionId: parsed.data.linkedInspectionId,
        actorAccountId: session.accountId,
        correlationId,
      });
      return NextResponse.json({ ok: true, correlationId });
    }
    const markedOverdue = await markOverduePreventiveTasks(db);
    return NextResponse.json({ markedOverdue, correlationId });
  } catch (err) {
    if (err instanceof Error && err.message === "PREVENTIVE_TASK_NOT_FOUND") {
      return jsonError(new ApiError(404, "NOT_FOUND", "Preventive task not found."), correlationId);
    }
    return jsonError(err, correlationId);
  }
}
