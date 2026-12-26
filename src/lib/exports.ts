import type { DbClient } from "@/db/client";
import { isManager } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";

function escapeCsv(val: unknown): string {
  const s = val === null || val === undefined ? "" : String(val);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function toCsv(headers: string[], rows: Record<string, unknown>[]): string {
  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCsv(row[h])).join(","));
  }
  return lines.join("\n");
}

export async function exportAuthorisedCsv(
  db: DbClient,
  input: {
    type: "owner_statements" | "vendor_payables" | "admin_audit";
    requestingAccountId: string;
    requestingPersonId: string;
    correlationId: string;
  }
): Promise<{ filename: string; csv: string }> {
  const isAdmin = await isManager(db, input.requestingAccountId);

  if (input.type === "admin_audit") {
    if (!isAdmin) throw new Error("FORBIDDEN");
    const res = await db.query(
      `SELECT id, occurred_at, actor_role, entity_type, entity_id, action, correlation_id
       FROM audit_events ORDER BY occurred_at DESC LIMIT 500`
    );
    await recordAudit(db, {
      actorAccountId: input.requestingAccountId,
      entityType: "export",
      action: "export.admin_audit",
      correlationId: input.correlationId,
    });
    return {
      filename: "ipm-audit-export.csv",
      csv: toCsv(
        ["id", "occurred_at", "actor_role", "entity_type", "entity_id", "action", "correlation_id"],
        res.rows
      ),
    };
  }

  if (input.type === "owner_statements") {
    const isOwner = !isAdmin
      ? (
          await db.query(
            `SELECT 1 FROM owner_statements WHERE owner_person_id = $1 LIMIT 1`,
            [input.requestingPersonId]
          )
        ).rows.length > 0
      : false;
    if (!isAdmin && !isOwner) throw new Error("FORBIDDEN");

    const res = isAdmin
      ? await db.query(
          `SELECT os.id, c.name AS complex_name, os.period_key,
                  os.gross_rent_collected_paise, os.approved_expenses_paise,
                  os.management_fee_paise, os.placement_fee_paise, os.net_payable_paise, os.status
           FROM owner_statements os
           JOIN properties p ON p.id = os.property_id
           JOIN complexes c ON c.id = p.complex_id
           ORDER BY os.created_at DESC`
        )
      : await db.query(
          `SELECT os.id, c.name AS complex_name, os.period_key,
                  os.gross_rent_collected_paise, os.approved_expenses_paise,
                  os.management_fee_paise, os.placement_fee_paise, os.net_payable_paise, os.status
           FROM owner_statements os
           JOIN properties p ON p.id = os.property_id
           JOIN complexes c ON c.id = p.complex_id
           WHERE os.owner_person_id = $1
           ORDER BY os.created_at DESC`,
          [input.requestingPersonId]
        );

    await recordAudit(db, {
      actorAccountId: input.requestingAccountId,
      entityType: "export",
      action: "export.owner_statements",
      correlationId: input.correlationId,
    });

    return {
      filename: "ipm-owner-statements.csv",
      csv: toCsv(
        [
          "id",
          "complex_name",
          "period_key",
          "gross_rent_collected_paise",
          "approved_expenses_paise",
          "management_fee_paise",
          "placement_fee_paise",
          "net_payable_paise",
          "status",
        ],
        res.rows
      ),
    };
  }

  // vendor_payables
  if (!isAdmin) {
    const isVendor = await db.query(
      `SELECT 1 FROM role_grants WHERE account_id = $1 AND role = 'vendor_manager' AND revoked_at IS NULL LIMIT 1`,
      [input.requestingAccountId]
    );
    if (!isVendor.rows[0]) throw new Error("FORBIDDEN");
  }

  const res = isAdmin
    ? await db.query(
        `SELECT vi.id, o.display_name AS vendor_name, vi.invoice_number, vi.amount_paise, vi.status, vi.created_at
         FROM vendor_invoices vi
         JOIN vendors v ON v.id = vi.vendor_id
         JOIN organisations o ON o.id = v.organisation_id
         ORDER BY vi.created_at DESC`
      )
    : await db.query(
        `SELECT vi.id, o.display_name AS vendor_name, vi.invoice_number, vi.amount_paise, vi.status, vi.created_at
         FROM vendor_invoices vi
         JOIN vendors v ON v.id = vi.vendor_id
         JOIN organisations o ON o.id = v.organisation_id
         JOIN role_grants rg ON rg.account_id = $1 AND rg.scope_type = 'organisation' AND rg.scope_id = v.organisation_id AND rg.revoked_at IS NULL AND (rg.effective_until IS NULL OR rg.effective_until > NOW())
         ORDER BY vi.created_at DESC`,
        [input.requestingAccountId]
      );

  await recordAudit(db, {
    actorAccountId: input.requestingAccountId,
    entityType: "export",
    action: "export.vendor_payables",
    correlationId: input.correlationId,
  });

  return {
    filename: "ipm-vendor-payables.csv",
    csv: toCsv(["id", "vendor_name", "invoice_number", "amount_paise", "status", "created_at"], res.rows),
  };
}
