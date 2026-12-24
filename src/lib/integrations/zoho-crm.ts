import crypto from "crypto";
import type { DbClient } from "@/db/client";
import type { OutboxRow } from "@/lib/outbox";
import { recordAudit } from "@/lib/audit";

export interface ZohoLeadPayload {
  localLeadId: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  intent: string;
  source: string;
  locality: string | null;
}

export interface ZohoCrmAdapter {
  upsertLead(payload: ZohoLeadPayload): Promise<{ externalId: string; externalVersion: string }>;
}

export type MockFailureMode = "none" | "timeout" | "rate_limit" | "auth_expired";

/**
 * Safe interim Zoho CRM Free adapter (Q06).
 * Simulates Zoho Leads upsert without requiring live paid/sandbox credentials,
 * while exercising idempotent external_mappings (D08) and failure modes (T19).
 */
export class MockZohoCrmAdapter implements ZohoCrmAdapter {
  public failureMode: MockFailureMode = "none";
  public readonly syncedLeads = new Map<string, ZohoLeadPayload & { externalId: string }>();

  async upsertLead(payload: ZohoLeadPayload): Promise<{ externalId: string; externalVersion: string }> {
    if (this.failureMode === "timeout") {
      throw new Error("ZOHO_TIMEOUT: Request timed out after 5000ms");
    }
    if (this.failureMode === "rate_limit") {
      throw new Error("ZOHO_RATE_LIMIT: 429 API credit limit exceeded");
    }
    if (this.failureMode === "auth_expired") {
      throw new Error("ZOHO_AUTH_EXPIRED: OAuth access token expired");
    }

    const existing = this.syncedLeads.get(payload.localLeadId);
    const externalId = existing?.externalId ?? `zoho_lead_${crypto.createHash("sha256").update(payload.localLeadId).digest("hex").slice(0, 12)}`;
    this.syncedLeads.set(payload.localLeadId, { ...payload, externalId });
    return { externalId, externalVersion: "1" };
  }
}

export function createZohoLeadSyncHandler(db: DbClient, adapter: ZohoCrmAdapter) {
  return async (event: OutboxRow): Promise<void> => {
    const p = event.payload_json as unknown as ZohoLeadPayload;
    const existingMap = await db.query<{ external_id: string }>(
      `SELECT external_id FROM external_mappings
       WHERE local_entity_type = 'lead' AND local_entity_id = $1 AND provider = 'zoho_crm' LIMIT 1`,
      [event.entity_id]
    );

    const result = await adapter.upsertLead({
      localLeadId: event.entity_id,
      fullName: p.fullName,
      email: p.email ?? null,
      phone: p.phone ?? null,
      intent: p.intent,
      source: p.source,
      locality: p.locality ?? null,
    });

    await db.transaction(async (tx) => {
      if (!existingMap.rows[0]) {
        await tx.query(
          `INSERT INTO external_mappings (local_entity_type, local_entity_id, provider, external_id, external_version)
           VALUES ('lead', $1, 'zoho_crm', $2, $3)
           ON CONFLICT (local_entity_type, local_entity_id, provider) DO UPDATE
             SET external_version = EXCLUDED.external_version, last_synced_at = NOW()`,
          [event.entity_id, result.externalId, result.externalVersion]
        );
      } else {
        await tx.query(
          `UPDATE external_mappings SET external_version = $2, last_synced_at = NOW()
           WHERE local_entity_type = 'lead' AND local_entity_id = $1 AND provider = 'zoho_crm'`,
          [event.entity_id, result.externalVersion]
        );
      }

      await tx.query(`UPDATE leads SET crm_sync_status = 'synced', updated_at = NOW() WHERE id = $1`, [
        event.entity_id,
      ]);

      await recordAudit(tx, {
        entityType: "lead",
        entityId: event.entity_id,
        action: "lead.crm_synced",
        correlationId: event.correlation_id,
        metadata: { externalId: result.externalId, provider: "zoho_crm" },
      });
    });
  };
}
