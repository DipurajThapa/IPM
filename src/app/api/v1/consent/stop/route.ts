import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { stopOffers } from "@/lib/consent";
import { limitVisitor } from "@/lib/rate-limit";
import { ApiError, getCorrelationId, jsonError, readJson } from "@/lib/api-helpers";

const schema = z.object({ token: z.string().min(20).max(200) });

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const db = await getDb();
    await limitVisitor(db, req, { name: "stop-offers", max: 20, minutes: 10 });
    const parsed = schema.safeParse(await readJson(req));
    if (!parsed.success) throw new ApiError(404, "STOP_LINK_UNKNOWN", "This link is not complete. Call us and we will stop the messages.");
    await stopOffers(db, parsed.data.token);
    return NextResponse.json({ ok: true, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
