import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { getCorrelationId, jsonError } from "@/lib/api-helpers";

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const db = await getDb();
    await db.query("SELECT 1 AS ok");
    return NextResponse.json({
      status: "ok",
      service: "ipm-platform",
      timestamp: new Date().toISOString(),
      correlationId,
    });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
