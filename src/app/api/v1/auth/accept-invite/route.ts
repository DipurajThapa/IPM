import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { acceptInvitation } from "@/lib/auth";
import { ApiError, getCorrelationId, jsonError, readJson } from "@/lib/api-helpers";

const acceptSchema = z.object({
  token: z.string().min(10),
  password: z.string().min(8).max(128),
});

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const body = await readJson(req);
    const parsed = acceptSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", "Use the full link from Ibhan, and a password of at least 8 characters.");
    }

    const db = await getDb();
    const res = await acceptInvitation(db, {
      rawToken: parsed.data.token,
      password: parsed.data.password,
      correlationId,
    });

    return NextResponse.json({ ...res, correlationId }, { status: 200 });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
