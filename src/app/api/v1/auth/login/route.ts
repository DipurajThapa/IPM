import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { authenticateWithPassword } from "@/lib/auth";
import { clientAddress } from "@/lib/rate-limit";
import { ApiError, getCorrelationId, jsonError, readJson } from "@/lib/api-helpers";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const body = await readJson(req);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", "Valid email and password are required.");
    }

    const db = await getDb();
    const ipAddress = clientAddress(req);
    const userAgent = req.headers.get("user-agent") ?? undefined;

    const result = await authenticateWithPassword(db, {
      email: parsed.data.email,
      password: parsed.data.password,
      ipAddress,
      userAgent,
      correlationId,
    });

    const cookieStore = await cookies();
    cookieStore.set("ipm_session", result.sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 7,
    });

    return NextResponse.json({
      accountId: result.accountId,
      personId: result.personId,
      correlationId,
    });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
