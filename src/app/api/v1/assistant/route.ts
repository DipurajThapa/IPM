import { after, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { ApiError, getCorrelationId, jsonError, readJson } from "@/lib/api-helpers";
import { answerVisitor } from "@/lib/assistant/answer";
import { aiIsOn, sendToClaude } from "@/lib/assistant/claude";
import { crmIsConnected } from "@/lib/integrations/zoho-crm";
import { syncNewLeads } from "@/lib/outbox-handlers";
import { limitVisitor, withinTotal } from "@/lib/rate-limit";

export const maxDuration = 120;

const AI_ANSWERS_A_DAY = 500;
const MINUTES_IN_DAY = 1440;
const schema = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().trim().min(1).max(1500) })).min(1).max(20)
    .refine((m) => m[0].role === "user" && m[m.length - 1].role === "user"),
});

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const db = await getDb();
    await limitVisitor(db, req, { name: "assistant", max: 40, minutes: 10 });
    const parsed = schema.safeParse(await readJson(req, 128_000));
    if (!parsed.success) throw new ApiError(422, "VALIDATION_ERROR", "Write a shorter message and send it again.");
    const useAi = aiIsOn() && (await withinTotal(db, { name: "assistant-ai", max: AI_ANSWERS_A_DAY, minutes: MINUTES_IN_DAY }));
    const answer = await answerVisitor(db, parsed.data.messages, { correlationId, send: useAi ? sendToClaude : null });
    if (answer.saved && crmIsConnected()) after(() => syncNewLeads(db));
    return NextResponse.json({ ...answer, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
