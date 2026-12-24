import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { authenticateWithPassword } from "@/lib/auth";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", "Valid email and password are required.");
    }

    const db = await getDb();
    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      req.headers.get("x-real-ip") ??
      undefined;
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
