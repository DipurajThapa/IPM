import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";
import { createPersonAndInvitation, revokeAccountAccess, type Role, type ScopeType } from "@/lib/auth";
import { expireOldLinks, INVITE_HOURS, type StaffActor } from "@/lib/owner-onboarding";

/** The logins staff manage from the desk: their own colleagues and repairers. */
const MANAGED = "('admin', 'vendor_manager', 'technician')";

export interface DeskLogin {
  personId: string; fullName: string; email: string; role: Role; scopeType: ScopeType; scopeId: string | null;
  /** False while a link is out and no password has been chosen. */
  active: boolean;
  you: boolean;
}

export async function listLogins(db: DbClient, selfAccountId: string): Promise<DeskLogin[]> {
  const res = await db.query<DeskLogin>(
    `SELECT a.person_id AS "personId", p.full_name AS "fullName", a.email, rg.role, rg.scope_type AS "scopeType", rg.scope_id AS "scopeId",
            TRUE AS active, a.id = $1::uuid AS you
     FROM role_grants rg JOIN accounts a ON a.id = rg.account_id JOIN persons p ON p.id = a.person_id
     WHERE rg.revoked_at IS NULL AND a.status = 'active' AND rg.role IN ${MANAGED}
     UNION ALL
     SELECT DISTINCT ON (i.person_id) i.person_id, p.full_name, i.email, i.role, i.scope_type, i.scope_id, FALSE, FALSE
     FROM invitations i JOIN persons p ON p.id = i.person_id
     WHERE i.used_at IS NULL AND i.expires_at > NOW() AND i.role IN ${MANAGED}
       AND NOT EXISTS (SELECT 1 FROM role_grants rg JOIN accounts a ON a.id = rg.account_id
                       WHERE a.person_id = i.person_id AND a.status = 'active' AND rg.revoked_at IS NULL AND rg.role IN ${MANAGED})`,
    [selfAccountId]
  );
  return res.rows.sort((x, y) => x.fullName.localeCompare(y.fullName));
}

async function link(db: DbClient, actor: StaffActor, to: { fullName: string; email: string; phone?: string; role: Role; scopeType: ScopeType; scopeId?: string | null }) {
  await expireOldLinks(db, to.email);
  const invite = await createPersonAndInvitation(db, {
    ...to, role: to.role as Exclude<Role, "visitor">, expiresInHours: INVITE_HOURS,
    createdByAccountId: actor.accountId, correlationId: actor.correlationId,
  });
  return { inviteToken: invite.rawToken };
}

/** A new colleague, or a new person at a repairer's firm when its organisation is given. */
export async function inviteLogin(db: DbClient, actor: StaffActor, input: { fullName: string; email: string; phone?: string; organisationId?: string }) {
  // A link to an existing login would replace its password, so a taken email is refused.
  const taken = await db.query(`SELECT 1 FROM accounts WHERE LOWER(email) = LOWER($1) AND status = 'active'`, [input.email]);
  if (taken.rows[0]) throw new Error("EMAIL_HAS_LOGIN");
  const { organisationId, ...person } = input;
  if (!organisationId) return link(db, actor, { ...person, role: "admin", scopeType: "global" });
  const firm = await db.query(`SELECT 1 FROM vendors WHERE organisation_id = $1 AND status = 'active'`, [organisationId]);
  if (!firm.rows[0]) throw new Error("VENDOR_NOT_FOUND");
  return link(db, actor, { ...person, role: "vendor_manager", scopeType: "organisation", scopeId: organisationId });
}

async function find(db: DbClient, actor: StaffActor, personId: string): Promise<DeskLogin> {
  const login = (await listLogins(db, actor.accountId)).find((l) => l.personId === personId);
  if (!login) throw new Error("LOGIN_NOT_FOUND");
  return login;
}

/** A fresh link to choose a new password. Choosing it signs out every old session. */
export async function resetLogin(db: DbClient, actor: StaffActor, input: { personId: string }) {
  const l = await find(db, actor, input.personId);
  return link(db, actor, { fullName: l.fullName, email: l.email, role: l.role, scopeType: l.scopeType, scopeId: l.scopeId });
}

/** Ends staff and repairer access at once. A flat the same person owns or rents stays theirs. */
export async function removeLogin(db: DbClient, actor: StaffActor, input: { personId: string }) {
  const l = await find(db, actor, input.personId);
  if (l.you) throw new Error("CANNOT_REMOVE_YOURSELF");
  await db.transaction(async (tx) => {
    await tx.query(`UPDATE invitations SET expires_at = NOW() WHERE person_id = $1 AND used_at IS NULL AND role IN ${MANAGED}`, [input.personId]);
    const account = (await tx.query<{ id: string }>(`SELECT id FROM accounts WHERE person_id = $1 AND status = 'active'`, [input.personId])).rows[0];
    if (account) {
      await tx.query(`UPDATE role_grants SET revoked_at = NOW() WHERE account_id = $1 AND revoked_at IS NULL AND role IN ${MANAGED}`, [account.id]);
      await tx.query(`UPDATE sessions SET revoked_at = NOW() WHERE account_id = $1 AND revoked_at IS NULL`, [account.id]);
      const other = await tx.query(`SELECT 1 FROM role_grants WHERE account_id = $1 AND revoked_at IS NULL`, [account.id]);
      if (!other.rows[0]) await revokeAccountAccess(tx, { targetAccountId: account.id, actorAccountId: actor.accountId, reason: "Removed by staff", correlationId: actor.correlationId });
    }
    await recordAudit(tx, { actorAccountId: actor.accountId, entityType: "account", entityId: account?.id ?? input.personId, action: "login.removed", correlationId: actor.correlationId, metadata: { role: l.role } });
  });
}
