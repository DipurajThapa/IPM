import { NextResponse } from "next/server";
import type { z } from "zod";
import type { DbClient } from "@/db/client";
import { requireAdmin } from "@/lib/session-guard";
import { isManager } from "@/lib/auth";
import { deskGuides } from "@/lib/guides";
import { DESK_ACTIONS, MANAGER_ONLY, type DeskActionName } from "@/lib/desk-actions";
import { listLogins } from "@/lib/logins";
import { loadDesk } from "@/lib/desk";
import type { StaffActor } from "@/lib/owner-onboarding";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireAdmin();
    const rows = Number(new URL(req.url).searchParams.get("rows"));
    const manager = await isManager(db, session.accountId);
    return NextResponse.json({
      ...(await loadDesk(db, Number.isInteger(rows) && rows > 0 ? rows : undefined)),
      manager, logins: manager ? await listLogins(db, session.accountId) : [], guides: await deskGuides(db), correlationId,
    });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireAdmin();
    const body = (await req.json()) as { action?: string };
    if (!body.action || !Object.hasOwn(DESK_ACTIONS, body.action)) throw new ApiError(422, "VALIDATION_ERROR", "That step does not exist.");
    if (MANAGER_ONLY.has(body.action) && !(await isManager(db, session.accountId))) throw new ApiError(403, "FORBIDDEN", "Only a manager can do this.");
    const step = DESK_ACTIONS[body.action as DeskActionName] as {
      schema: z.ZodTypeAny;
      run: (db: DbClient, actor: StaffActor, input: unknown) => Promise<unknown>;
    };
    const parsed = step.schema.safeParse(body);
    if (!parsed.success) throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Check the form and try again.");
    const result = await step.run(db, { accountId: session.accountId, correlationId }, parsed.data);
    return NextResponse.json({ ...(result ?? { ok: true }), correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
