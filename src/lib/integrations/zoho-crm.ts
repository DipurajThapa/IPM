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
  needs?: string | null;
  /** The record this lead already has in the CRM. */
  externalId?: string;
}

const CRM_TIMEOUT_MS = 10_000;
/** Marks a record made for one lead only. Older mappings came from matching on contact details and can be shared. */
const OWN_RECORD = "v8-own";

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

/**
 * Production-capable Zoho CRM Free v8 REST adapter (INT-01 / Q06).
 * Uses standard Leads module only (no custom fields/modules assumed on Free tier).
 */
export class LiveZohoCrmAdapter implements ZohoCrmAdapter {
  constructor(
    private readonly config: {
      clientId: string;
      clientSecret: string;
      refreshToken: string;
      accountsUrl?: string;
      apiDomain?: string;
    }
  ) {
    if (!config.clientId || !config.clientSecret || !config.refreshToken) {
      throw new Error("ZOHO_CREDENTIALS_MISSING");
    }
  }

  private async getAccessToken(): Promise<string> {
    const accountsBase = this.config.accountsUrl ?? "https://accounts.zoho.in";
    const params = new URLSearchParams({
      refresh_token: this.config.refreshToken,
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
      grant_type: "refresh_token",
    });
    // In the body, not the address, so the secrets stay out of server logs.
    const res = await fetch(`${accountsBase}/oauth/v2/token`, { method: "POST", body: params, signal: AbortSignal.timeout(CRM_TIMEOUT_MS) });
    if (!res.ok) {
      throw new Error(`ZOHO_AUTH_ERROR: HTTP ${res.status}`);
    }
    const data = (await res.json()) as { access_token?: string; error?: string };
    if (!data.access_token) {
      throw new Error(`ZOHO_AUTH_ERROR: ${data.error ?? "missing access_token"}`);
    }
    return data.access_token;
  }

  async upsertLead(payload: ZohoLeadPayload): Promise<{ externalId: string; externalVersion: string }> {
    const accessToken = await this.getAccessToken();
    const apiBase = this.config.apiDomain ?? "https://www.zohoapis.in";
    // One CRM record per lead, never matched by email or phone: those are whatever a stranger typed, and two people can share them.
    const known = payload.externalId;
    const res = await fetch(`${apiBase}/crm/v8/Leads${known ? `/${encodeURIComponent(known)}` : ""}`, {
      method: known ? "PUT" : "POST",
      signal: AbortSignal.timeout(CRM_TIMEOUT_MS),
      headers: {
        Authorization: `Zoho-oauthtoken ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        data: [
          {
            id: known,
            Last_Name: payload.fullName,
            Email: payload.email ?? undefined,
            Phone: payload.phone ?? undefined,
            Lead_Source: payload.source,
            Description: `Intent: ${payload.intent} | Locality: ${payload.locality ?? "Joka"} ${payload.needs ? ` | Wants: ${payload.needs}` : ""} | LocalID: ${payload.localLeadId}`,
          },
        ],
      }),
    });

    if (res.status === 429) {
      throw new Error("ZOHO_RATE_LIMIT: 429");
    }
    if (!res.ok) {
      throw new Error(`ZOHO_API_ERROR: HTTP ${res.status}`);
    }
    const body = (await res.json()) as {
      data?: { code?: string; details?: { id?: string } }[];
    };
    // Only a stated success makes the id ours: an error reply can name someone else's record.
    const row = body.data?.[0];
    const id = row?.details?.id;
    if (row?.code !== "SUCCESS" || !id) {
      throw new Error(`ZOHO_UPSERT_FAILED: ${row?.code ?? "unknown"}`);
    }
    return { externalId: id, externalVersion: OWN_RECORD };
  }
}

export function crmIsConnected(): boolean {
  return Boolean(process.env.ZOHO_CLIENT_ID && process.env.ZOHO_CLIENT_SECRET && process.env.ZOHO_REFRESH_TOKEN);
}

export function createZohoAdapterFromEnv(): { adapter: ZohoCrmAdapter; mode: "live" | "mock" } {
  const clientId = process.env.ZOHO_CLIENT_ID;
  const clientSecret = process.env.ZOHO_CLIENT_SECRET;
  const refreshToken = process.env.ZOHO_REFRESH_TOKEN;
  if (clientId && clientSecret && refreshToken) {
    return {
      adapter: new LiveZohoCrmAdapter({
        clientId,
        clientSecret,
        refreshToken,
        accountsUrl: process.env.ZOHO_ACCOUNTS_URL,
        apiDomain: process.env.ZOHO_API_DOMAIN,
      }),
      mode: "live",
    };
  }
  if (process.env.IPM_ENV === "production") {
    throw new Error("ZOHO_CREDENTIALS_MISSING_IN_PRODUCTION");
  }
  return { adapter: new MockZohoCrmAdapter(), mode: "mock" };
}

export function createZohoLeadSyncHandler(db: DbClient, adapter: ZohoCrmAdapter) {
  return async (event: OutboxRow): Promise<void> => {
    const p = event.payload_json as unknown as ZohoLeadPayload;
    const erased = await db.query(`SELECT 1 FROM leads WHERE id = $1 AND full_name = 'Removed' AND status = 'withdrawn'`, [event.entity_id]);
    if (erased.rows.length) return;
    const existingMap = await db.query<{ external_id: string; external_version: string | null }>(
      `SELECT external_id, external_version FROM external_mappings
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
      needs: p.needs ?? null,
      externalId: existingMap.rows[0]?.external_version === OWN_RECORD ? existingMap.rows[0].external_id : undefined,
    }).catch(async (err: unknown) => {
      await db.query(`UPDATE leads SET crm_sync_status = 'failed', updated_at = NOW() WHERE id = $1`, [event.entity_id]);
      throw err;
    });

    await db.transaction(async (tx) => {
      await tx.query(
        `INSERT INTO external_mappings (local_entity_type, local_entity_id, provider, external_id, external_version)
         VALUES ('lead', $1, 'zoho_crm', $2, $3)
         ON CONFLICT (local_entity_type, local_entity_id, provider) DO UPDATE
           SET external_id = EXCLUDED.external_id, external_version = EXCLUDED.external_version, last_synced_at = NOW()`,
        [event.entity_id, result.externalId, result.externalVersion]
      );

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
