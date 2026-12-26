import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, requireManager } from "@/lib/session-guard";
import { DEFAULT_RULES, listActiveRules, upsertRuleConfig } from "@/lib/rules";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const upsertSchema = z.object({
  ruleKey: z.string().min(2).max(80),
  valueJson: z.record(z.unknown()),
});

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db } = await requireAdmin();
    const rules = await listActiveRules(db);
    return NextResponse.json({ rules, defaults: DEFAULT_RULES, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireManager();
    const body = await req.json();
    const parsed = upsertSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid rule config.");
    }
    const res = await upsertRuleConfig(db, {
      ...parsed.data,
      actorAccountId: session.accountId,
      correlationId,
    });
    return NextResponse.json({ ...res, correlationId }, { status: 201 });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
