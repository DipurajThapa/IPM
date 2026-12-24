import { LiveZohoCrmAdapter } from "@/lib/integrations/zoho-crm";

/**
 * Verifies live Zoho CRM Free v8 API connectivity using authorised credentials.
 * Fails loudly if credentials are missing; never silently falls back to MockZohoCrmAdapter.
 */
async function main() {
  const clientId = process.env.ZOHO_CLIENT_ID ?? "";
  const clientSecret = process.env.ZOHO_CLIENT_SECRET ?? "";
  const refreshToken = process.env.ZOHO_REFRESH_TOKEN ?? "";

  if (!clientId || !clientSecret || !refreshToken) {
    console.error("ZOHO_CREDENTIALS_MISSING: Set ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, and ZOHO_REFRESH_TOKEN.");
    process.exit(1);
  }

  const adapter = new LiveZohoCrmAdapter({
    clientId,
    clientSecret,
    refreshToken,
    accountsUrl: process.env.ZOHO_ACCOUNTS_URL,
    apiDomain: process.env.ZOHO_API_DOMAIN,
  });

  const res = await adapter.upsertLead({
    localLeadId: `smoke-${Date.now()}`,
    fullName: "IPM Smoke Test Lead",
    email: `smoke-${Date.now()}@ibhanpm.local`,
    phone: "+919830000000",
    intent: "owner_management",
    source: "manual",
    locality: "Joka",
  });

  console.log("Live Zoho CRM v8 upsert PASSED:", res);
}

main().catch((err) => {
  console.error("Live Zoho CRM verification failed:", err);
  process.exit(1);
});
