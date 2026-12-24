import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";

export const DEFAULT_RULES = {
  sla_hours_by_priority: {
    emergency: 4,
    urgent: 24,
    standard: 72,
    preventive: 168,
  },
  approval_threshold_paise: {
    auto_approve_max_paise: 0, // R07: Fail-closed; 0 means every quote requires explicit human approval
  },
  preventive_schedule: {
    default_interval_days: 180,
  },
} as const;

export async function getActiveRule<T>(
  db: DbClient,
  ruleKey: string,
  fallback: T
): Promise<T> {
  const res = await db.query<{ value_json: T }>(
    `SELECT value_json FROM rule_configs
     WHERE rule_key = $1 AND is_active = TRUE
     ORDER BY version DESC LIMIT 1`,
    [ruleKey]
  );
  return res.rows[0]?.value_json ?? fallback;
}

export async function listActiveRules(db: DbClient) {
  const res = await db.query<{
    id: string;
    rule_key: string;
    version: number;
    value_json: Record<string, unknown>;
    created_at: string;
  }>(
    `SELECT id, rule_key, version, value_json, created_at
     FROM rule_configs WHERE is_active = TRUE
     ORDER BY rule_key ASC, version DESC`
  );
  return res.rows;
}

export async function upsertRuleConfig(
  db: DbClient,
  input: {
    ruleKey: string;
    valueJson: Record<string, unknown>;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<{ ruleId: string; version: number }> {
  return db.transaction(async (tx) => {
    const maxRes = await tx.query<{ max_ver: number | null }>(
      `SELECT MAX(version) AS max_ver FROM rule_configs WHERE rule_key = $1`,
      [input.ruleKey]
    );
    const nextVersion = (maxRes.rows[0]?.max_ver ?? 0) + 1;

    await tx.query(
      `UPDATE rule_configs SET is_active = FALSE WHERE rule_key = $1 AND is_active = TRUE`,
      [input.ruleKey]
    );

    const ins = await tx.query<{ id: string }>(
      `INSERT INTO rule_configs (rule_key, version, value_json, is_active, updated_by)
       VALUES ($1, $2, $3::jsonb, TRUE, $4)
       RETURNING id`,
      [input.ruleKey, nextVersion, JSON.stringify(input.valueJson), input.actorAccountId]
    );

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      actorRole: "admin",
      entityType: "rule_config",
      entityId: ins.rows[0].id,
      action: "rule_config.updated",
      correlationId: input.correlationId,
      metadata: { ruleKey: input.ruleKey, version: nextVersion },
    });

    return { ruleId: ins.rows[0].id, version: nextVersion };
  });
}
