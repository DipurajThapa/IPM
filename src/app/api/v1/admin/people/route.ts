import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/session-guard";
import { searchContacts } from "@/lib/people-records";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const schema = z.object({ query: z.string().trim().min(2).max(120) });

/** A POST, so names and phone numbers never sit in a web address or a server log. */
export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db } = await requireAdmin();
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) throw new ApiError(422, "VALIDATION_ERROR", "Type at least two letters or numbers.");
    return NextResponse.json({ records: await searchContacts(db, parsed.data.query), correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
