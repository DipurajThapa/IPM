import type { DbClient } from "@/db/client";
import { crmIsConnected, createZohoAdapterFromEnv, createZohoLeadSyncHandler } from "@/lib/integrations/zoho-crm";
import { processOutboxBatch } from "@/lib/outbox";

/**
 * Sends waiting enquiries to the CRM. Used by the worker, the staff button and new enquiries alike.
 * Messages to renters stay queued: no email or WhatsApp sender is connected, so staff send them from the desk.
 */
export async function runOutbox(db: DbClient) {
  const { adapter, mode } = createZohoAdapterFromEnv();
  const result = await processOutboxBatch(db, { "lead.created": createZohoLeadSyncHandler(db, adapter) }, { onlyTypes: ["lead.created"] });
  return { ...result, crmMode: mode };
}

/** Called after the reply has gone out. A CRM failure is stored on the event and tried again later. */
export async function syncNewLeads(db: DbClient): Promise<void> {
  if (crmIsConnected()) await runOutbox(db);
}
