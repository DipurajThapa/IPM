import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { limitVisitor } from "@/lib/rate-limit";
import { closeVisit, freeVisitTimes, getVisit, moveVisit } from "@/lib/visits";
import { ApiError, getCorrelationId, jsonError, readJson } from "@/lib/api-helpers";

const token = z.string().min(20).max(100);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("show"), token }),
  z.object({ action: z.literal("move"), token, startAt: z.string().datetime() }),
  z.object({ action: z.literal("cancel"), token }),
]);

/** Free times for one flat. */
export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const slug = new URL(req.url).searchParams.get("flat") ?? "";
    return NextResponse.json({ times: await freeVisitTimes(await getDb(), slug), correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

/** The renter's private link. The key comes in the body so it never lands in a server log. */
export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const db = await getDb();
    await limitVisitor(db, req, { name: "visit-link", max: 30, minutes: 10 });
    const parsed = schema.safeParse(await readJson(req));
    if (!parsed.success) throw new ApiError(422, "VALIDATION_ERROR", "This link is not complete. Open it again from where you saved it.");
    const { data } = parsed;
    const key = { token: data.token };
    if (data.action === "move") return NextResponse.json({ visit: await moveVisit(db, key, data.startAt, { correlationId }), correlationId });
    if (data.action === "cancel") return NextResponse.json({ visit: await closeVisit(db, key, "cancelled", { correlationId }), correlationId });
    return NextResponse.json({ visit: await getVisit(db, data.token), correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
