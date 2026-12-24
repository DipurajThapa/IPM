import crypto from "crypto";
import { NextResponse } from "next/server";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
  }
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
  const message = err instanceof Error ? err.message : "Unexpected internal error";
  if (message === "FORBIDDEN") {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Access denied", correlationId } },
      { status: 403 }
    );
  }
  if (message === "INVALID_CREDENTIALS") {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Invalid credentials", correlationId } },
      { status: 401 }
    );
  }
  return NextResponse.json(
    { error: { code: "INTERNAL_ERROR", message: "Internal server error", correlationId } },
    { status: 500 }
  );
}
