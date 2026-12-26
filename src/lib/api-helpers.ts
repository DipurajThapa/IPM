import crypto from "crypto";
import { NextResponse } from "next/server";
import { DOMAIN_ERRORS } from "@/lib/domain-errors";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
  }
}

/** Reads JSON from a signed-out caller, and stops before a huge body is held in memory. */
export async function readJson(req: Request, maxBytes = 32_000): Promise<Awaited<ReturnType<Request["json"]>>> {
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of (req.body ?? []) as unknown as AsyncIterable<Uint8Array>) {
    size += part.byteLength;
    if (size > maxBytes) throw new ApiError(413, "TOO_LARGE", "That is too much to send at once. Shorten it and send it again.");
    parts.push(part);
  }
  return JSON.parse(Buffer.concat(parts).toString("utf8"));
}

export function getCorrelationId(req?: Request): string {
  return req?.headers.get("x-correlation-id") || crypto.randomUUID();
}

export function jsonError(err: unknown, correlationId: string): NextResponse {
  if (err instanceof ApiError) {
    return NextResponse.json(
      { error: { code: err.code, message: err.message, correlationId } },
      { status: err.status }
    );
  }
  // The body was not readable JSON.
  if (err instanceof SyntaxError) return NextResponse.json({ error: { code: "BAD_REQUEST", message: "That request could not be read. Reload the page and try again.", correlationId } }, { status: 400 });
  const message = err instanceof Error ? err.message : "Unexpected internal error";
  if (message === "FORBIDDEN") {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Access denied", correlationId } },
      { status: 403 }
    );
  }
  if (Object.hasOwn(DOMAIN_ERRORS, message)) {
    const [status, text] = DOMAIN_ERRORS[message];
    return NextResponse.json({ error: { code: message, message: text, correlationId } }, { status });
  }
  if (message === "INVALID_CREDENTIALS") {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "That email and password do not match. Check both and try again.", correlationId } },
      { status: 401 }
    );
  }
  // Postgres: two people saved the same thing at the same moment (deadlock, or the same unique value).
  const pgCode = (err as { code?: unknown } | null)?.code;
  if (pgCode === "40P01" || pgCode === "23505") {
    return NextResponse.json({ error: { code: "SAVED_AT_THE_SAME_TIME", message: "Someone else saved this at the same moment. Refresh the page and check.", correlationId } }, { status: 409 });
  }
  if (pgCode === "22P02") {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Something in that request is not in the right form.", correlationId } }, { status: 422 });
  }
  // Only here, so the page says nothing about the cause but staff can find it by its number.
  console.error(JSON.stringify({ level: "error", service: "api", timestamp: new Date().toISOString(), correlationId, message }));
  return NextResponse.json(
    { error: { code: "INTERNAL_ERROR", message: "Internal server error", correlationId } },
    { status: 500 }
  );
}
