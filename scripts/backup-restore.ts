import fs from "fs";
import path from "path";
import type { DbClient } from "@/db/client";
import type { StorageAdapter } from "@/lib/vault";

// Ordered by foreign-key dependencies for clean restore
const SNAPSHOT_TABLES = [
  "persons",
  "organisations",
  "accounts",
  "invitations",
  "role_grants",
  "sessions",
  "documents",
  "complexes",
  "properties",
  "ownerships",
  "management_agreements",
  "leads",
  "consent_records",
  "follow_ups",
  "external_mappings",
  "inspections",
  "inspection_items",
  "property_assets",
  "listings",
  "appointments",
  "applications",
  "verification_cases",
  "tenancies",
  "tenancy_parties",
  "tenancy_renewals",
  "charges",
  "payments",
  "payment_allocations",
  "deposit_obligations",
  "deposit_receipts",
  "ledger_entries",
  "owner_statements",
  "vendors",
  "technicians",
  "service_requests",
  "work_orders",
  "quotes",
  "completion_evidences",
  "vendor_invoices",
  "recurring_schedules",
  "disputes",
  "outbox_events",
  "integration_inbox",
  "audit_events",
  "rule_configs",
  "guide_posts",
  "communications",
  "notification_deliveries",
];

export interface VaultFileBackup {
  storageKey: string;
  contentBase64: string;
}

export interface BackupSnapshot {
  createdAt: string;
  tables: Record<string, Record<string, unknown>[]>;
  vaultFiles?: VaultFileBackup[];
}

function collectVaultFiles(vaultRoot: string): VaultFileBackup[] {
  if (!fs.existsSync(vaultRoot)) return [];
  const files: VaultFileBackup[] = [];

  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const rel = path.relative(vaultRoot, full).replace(/\\/g, "/");
        files.push({
          storageKey: rel,
          contentBase64: fs.readFileSync(full).toString("base64"),
        });
      }
    }
  };

  walk(vaultRoot);
  return files;
}

export async function exportJsonSnapshot(
  db: DbClient,
  outPath?: string,
  vaultRoot?: string,
  vaultAdapter?: StorageAdapter
): Promise<BackupSnapshot> {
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

  let vaultFiles = vaultRoot ? collectVaultFiles(vaultRoot) : undefined;
  if (!vaultFiles && vaultAdapter && tables.documents?.length) {
    vaultFiles = [];
    for (const doc of tables.documents) {
      const storageKey = typeof doc.storage_key === "string" ? doc.storage_key : null;
      if (!storageKey) continue;
      const buf = await vaultAdapter.get(storageKey);
      vaultFiles.push({ storageKey, contentBase64: buf.toString("base64") });
    }
  }

  const snapshot: BackupSnapshot = {
    createdAt: new Date().toISOString(),
    tables,
    vaultFiles,
  };

  if (outPath) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(snapshot, null, 2), "utf8");
  }

  return snapshot;
}

export async function restoreJsonSnapshot(
  db: DbClient,
  snapshot: BackupSnapshot,
  vaultRoot?: string,
  vaultAdapter?: StorageAdapter
): Promise<{ tableCounts: Record<string, number>; restoredVaultFiles: number }> {
  const tableCounts: Record<string, number> = {};
  for (const tbl of SNAPSHOT_TABLES) {
    const rows = snapshot.tables[tbl];
    if (!rows || rows.length === 0) {
      tableCounts[tbl] = 0;
      continue;
    }
    const colTypesRes = await db.query<{ column_name: string; data_type: string }>(
      `SELECT column_name, data_type FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = $1`,
      [tbl]
    );
    const arrayCols = new Set(
      colTypesRes.rows.filter((c) => c.data_type === "ARRAY").map((c) => c.column_name)
    );

    for (const row of rows) {
      const cols = Object.keys(row);
      const placeholders = cols.map((_, idx) => `$${idx + 1}`).join(", ");
      const values = cols.map((c) => {
        const v = row[c];
        if (Array.isArray(v) && arrayCols.has(c)) {
          return `{${v.map((el) => `"${String(el).replace(/"/g, '\\"')}"`).join(",")}}`;
        }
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
    tableCounts[tbl] = rows.length;
  }

  let restoredVaultFiles = 0;
  if (snapshot.vaultFiles) {
    for (const vf of snapshot.vaultFiles) {
      const clean = vf.storageKey.replace(/\\/g, "/");
      if (clean.includes("..") || path.isAbsolute(clean)) continue;
      const data = Buffer.from(vf.contentBase64, "base64");
      if (vaultAdapter) {
        await vaultAdapter.put(clean, data);
        restoredVaultFiles++;
      } else if (vaultRoot) {
        const target = path.resolve(vaultRoot, clean);
        if (!target.startsWith(path.resolve(vaultRoot))) continue;
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, data);
        restoredVaultFiles++;
      }
    }
  }

  return { tableCounts, restoredVaultFiles };
}
