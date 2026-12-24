import type { DbClient } from "@/db/client";

const SENSITIVE_KEYS = new Set([
  "password",
  "passwordhash",
  "token",
  "secret",
  "authorization",
  "cookie",
  "pan",
  "aadhaar",
  "bankaccount",
  "ifsc",
]);

export function redactMetadata(input: Record<string, unknown>): Record<string, unknown> {
  const redactValue = (val: unknown): unknown => {
    if (Array.isArray(val)) {
      return val.map(redactValue);
    }
    if (val && typeof val === "object") {
      return redactMetadata(val as Record<string, unknown>);
    }
    return val;
  };

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (SENSITIVE_KEYS.has(k.toLowerCase())) {
      out[k] = "[REDACTED]";
    } else {
      out[k] = redactValue(v);
    }
  }
  return out;
}

export interface AuditInput {
  actorAccountId?: string | null;
  actorRole?: string | null;
  scopeType?: string | null;
  scopeId?: string | null;
  entityType: string;
  entityId?: string | null;
  action: string;
  correlationId: string;
  metadata?: Record<string, unknown>;
}

export async function recordAudit(db: DbClient, input: AuditInput): Promise<void> {
  const safeMeta = redactMetadata(input.metadata ?? {});
  await db.query(
    `INSERT INTO audit_events (
      actor_account_id, actor_role, scope_type, scope_id,
      entity_type, entity_id, action, correlation_id, metadata_json
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
    [
      input.actorAccountId ?? null,
      input.actorRole ?? null,
      input.scopeType ?? null,
      input.scopeId ?? null,
      input.entityType,
      input.entityId ?? null,
      input.action,
      input.correlationId,
      JSON.stringify(safeMeta),
    ]
  );
}
