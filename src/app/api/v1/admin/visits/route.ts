import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/session-guard";
import { closeVisit, moveVisit, newVisitLink } from "@/lib/visits";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const visitId = z.string().uuid();
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("move"), visitId, startAt: z.string().datetime() }),
  z.object({ action: z.literal("close"), visitId, outcome: z.enum(["attended", "missed", "cancelled"]) }),
  z.object({ action: z.literal("new_link"), visitId }),
]);

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireAdmin();
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) throw new ApiError(422, "VALIDATION_ERROR", "Choose a visit and a time.");
    const { data } = parsed;
    const by = { correlationId, accountId: session.accountId };
    if (data.action === "new_link") return NextResponse.json({ ...(await newVisitLink(db, data.visitId)), correlationId });
    const visit = data.action === "move"
      ? await moveVisit(db, { id: data.visitId }, data.startAt, by)
      : await closeVisit(db, { id: data.visitId }, data.outcome, by);
    return NextResponse.json({ visit, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
