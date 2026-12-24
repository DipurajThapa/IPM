import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { acceptInvitation } from "@/lib/auth";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const acceptSchema = z.object({
  token: z.string().min(10),
  password: z.string().min(8).max(128),
});

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const body = await req.json();
    const parsed = acceptSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", "Valid token and password (min 8 chars) required.");
    }

    const db = await getDb();
    const res = await acceptInvitation(db, {
      rawToken: parsed.data.token,
      password: parsed.data.password,
      correlationId,
    });

    return NextResponse.json({ ...res, correlationId }, { status: 200 });
  } catch (err) {
    if (
      err instanceof Error &&
      ["INVALID_INVITATION", "INVITATION_ALREADY_USED", "INVITATION_EXPIRED"].includes(err.message)
    ) {
      return jsonError(new ApiError(400, err.message, err.message), correlationId);
    }
    return jsonError(err, correlationId);
  }
}
