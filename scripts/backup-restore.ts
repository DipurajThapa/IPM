import fs from "fs";
import path from "path";
import type { DbClient } from "@/db/client";

const SNAPSHOT_TABLES = [
  "persons",
  "organisations",
  "accounts",
  "role_grants",
  "documents",
  "complexes",
  "properties",
  "ownerships",
  "management_agreements",
  "leads",
  "external_mappings",
  "outbox_events",
  "audit_events",
  "rule_configs",
];

export interface BackupSnapshot {
  createdAt: string;
  tables: Record<string, Record<string, unknown>[]>;
}

export async function exportJsonSnapshot(db: DbClient, outPath?: string): Promise<BackupSnapshot> {
  const tables: Record<string, Record<string, unknown>[]> = {};
  for (const tbl of SNAPSHOT_TABLES) {
    const check = await db.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = $1
       ) AS exists`,
      [tbl]
    );
    if (!check.rows[0]?.exists) continue;
    const res = await db.query<Record<string, unknown>>(`SELECT * FROM ${tbl}`);
    tables[tbl] = res.rows;
  }

  const snapshot: BackupSnapshot = {
    createdAt: new Date().toISOString(),
    tables,
  };

  if (outPath) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(snapshot, null, 2), "utf8");
  }

  return snapshot;
}

export async function restoreJsonSnapshot(db: DbClient, snapshot: BackupSnapshot): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const tbl of SNAPSHOT_TABLES) {
    const rows = snapshot.tables[tbl];
    if (!rows || rows.length === 0) {
      counts[tbl] = 0;
      continue;
    }
    for (const row of rows) {
      const cols = Object.keys(row);
      const placeholders = cols.map((_, idx) => `$${idx + 1}`).join(", ");
      const values = cols.map((c) => {
        const v = row[c];
        if (v !== null && typeof v === "object" && !(v instanceof Date)) {
          return JSON.stringify(v);
        }
        return v;
      });
      await db.query(
        `INSERT INTO ${tbl} (${cols.join(", ")}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`,
        values
      );
    }
    counts[tbl] = rows.length;
  }
  return counts;
}
