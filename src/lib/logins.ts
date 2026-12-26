import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";
import { createPersonAndInvitation, revokeAccountAccess, type Role, type ScopeType } from "@/lib/auth";
import { INVITE_HOURS, type StaffActor } from "@/lib/owner-onboarding";

/** The logins staff manage from the desk: their own colleagues and repairers. */
const MANAGED = "('admin', 'vendor_manager', 'technician')";

export interface DeskLogin {
  personId: string; fullName: string; email: string; role: Role; scopeType: ScopeType; scopeId: string | null;
  /** False while a link is out and no password has been chosen. */
  active: boolean;
  you: boolean;
  /** Staff marked for daily work only. */
  limited: boolean;
}

export async function listLogins(db: DbClient, selfAccountId: string): Promise<DeskLogin[]> {
  const res = await db.query<DeskLogin>(
    `SELECT a.person_id AS "personId", p.full_name AS "fullName", a.email, rg.role, rg.scope_type AS "scopeType", rg.scope_id AS "scopeId",
            TRUE AS active, a.id = $1::uuid AS you, p.desk_limited AS limited
     FROM role_grants rg JOIN accounts a ON a.id = rg.account_id JOIN persons p ON p.id = a.person_id
     WHERE rg.revoked_at IS NULL AND a.status = 'active' AND rg.role IN ${MANAGED}
     UNION ALL
     SELECT DISTINCT ON (i.person_id) i.person_id, p.full_name, i.email, i.role, i.scope_type, i.scope_id, FALSE, FALSE, p.desk_limited
     FROM invitations i JOIN persons p ON p.id = i.person_id
     WHERE i.used_at IS NULL AND i.expires_at > NOW() AND i.role IN ${MANAGED}
       AND NOT EXISTS (SELECT 1 FROM role_grants rg JOIN accounts a ON a.id = rg.account_id
                       WHERE a.person_id = i.person_id AND a.status = 'active' AND rg.revoked_at IS NULL AND rg.role IN ${MANAGED})`,
    [selfAccountId]
  );
  return res.rows.sort((x, y) => x.fullName.localeCompare(y.fullName));
}

async function link(db: DbClient, actor: StaffActor, to: { fullName: string; email: string; phone?: string; role: Role; scopeType: ScopeType; scopeId?: string | null; personId?: string }) {
  const invite = await createPersonAndInvitation(db, {
    ...to, role: to.role as Exclude<Role, "visitor">, expiresInHours: INVITE_HOURS,
    createdByAccountId: actor.accountId, correlationId: actor.correlationId,
  });
  return { inviteToken: invite.rawToken, personId: invite.personId };
}

/** A new colleague, or a new person at a repairer's firm when its organisation is given. */
export async function inviteLogin(db: DbClient, actor: StaffActor, input: { fullName: string; email: string; phone?: string; organisationId?: string; dailyOnly?: boolean; jobsOnly?: boolean }) {
  // A link to an existing login would replace its password, so a taken email is refused.
  const taken = await db.query(
    `SELECT 1 FROM accounts a JOIN persons p ON p.id = a.person_id
     WHERE a.status = 'active' AND (LOWER(a.email) = LOWER($1) OR LOWER(p.email) = LOWER($1))`,
    [input.email]
  );
  if (taken.rows[0]) throw new Error("EMAIL_HAS_LOGIN");
  const { organisationId, dailyOnly, jobsOnly, ...person } = input;
  if (!organisationId) {
    const made = await link(db, actor, { ...person, role: "admin", scopeType: "global" });
    await db.query(`UPDATE persons SET desk_limited = $2 WHERE id = $1`, [made.personId, dailyOnly === true]);
    return made;
  }
  const firm = await db.query(`SELECT 1 FROM vendors WHERE organisation_id = $1 AND status = 'active'`, [organisationId]);
  if (!firm.rows[0]) throw new Error("VENDOR_NOT_FOUND");
  return link(db, actor, { ...person, role: jobsOnly ? "technician" : "vendor_manager", scopeType: "organisation", scopeId: organisationId });
}

async function find(db: DbClient, actor: StaffActor, personId: string): Promise<DeskLogin> {
  const login = (await listLogins(db, actor.accountId)).find((l) => l.personId === personId);
  if (!login) throw new Error("LOGIN_NOT_FOUND");
  return login;
}

/** Moves a colleague between manager and daily work. Nobody changes their own, so a manager always remains. */
export async function setLoginLevel(db: DbClient, actor: StaffActor, input: { personId: string; dailyOnly: boolean }) {
  const l = await find(db, actor, input.personId);
  if (l.role !== "admin") throw new Error("LOGIN_NOT_FOUND");
  if (l.you) throw new Error("CANNOT_CHANGE_YOURSELF");
  await db.query(`UPDATE persons SET desk_limited = $2 WHERE id = $1`, [input.personId, input.dailyOnly]);
  await recordAudit(db, { actorAccountId: actor.accountId, actorRole: "admin", entityType: "person", entityId: input.personId, action: input.dailyOnly ? "login.set_daily_work" : "login.set_manager", correlationId: actor.correlationId });
}

/** A fresh link to choose a new password. Choosing it signs out every old session. */
export async function resetLogin(db: DbClient, actor: StaffActor, input: { personId: string }) {
  const l = await find(db, actor, input.personId);
  return link(db, actor, { personId: l.personId, fullName: l.fullName, email: l.email, role: l.role, scopeType: l.scopeType, scopeId: l.scopeId });
}

/** Ends staff and repairer access at once. A flat the same person owns or rents stays theirs. */
export async function removeLogin(db: DbClient, actor: StaffActor, input: { personId: string }) {
  const l = await find(db, actor, input.personId);
  const own = await db.query(`SELECT 1 FROM accounts WHERE id = $1 AND person_id = $2`, [actor.accountId, input.personId]);
  if (own.rows[0]) throw new Error("CANNOT_REMOVE_YOURSELF");
  await db.transaction(async (tx) => {
    // Links first: this waits for one being accepted right now, so its account is in the list read next.
    await tx.query(`UPDATE invitations SET expires_at = NOW() WHERE used_at IS NULL AND role IN ${MANAGED} AND person_id = $1`, [input.personId]);
    const accounts = (await tx.query<{ id: string; email: string }>(`SELECT id, email FROM accounts WHERE person_id = $1`, [input.personId])).rows;
    // By address too, so that no unused link to any of their accounts survives.
    await tx.query(
      `UPDATE invitations SET expires_at = NOW() WHERE used_at IS NULL AND role IN ${MANAGED} AND (person_id = $1 OR LOWER(email) = ANY($2::text[]))`,
      [input.personId, [l.email, ...accounts.map((a) => a.email)].map((e) => e.toLowerCase())]
    );
    for (const account of accounts) await endStaffAccess(tx, actor, account.id);
    await recordAudit(tx, { actorAccountId: actor.accountId, entityType: "account", entityId: accounts[0]?.id ?? input.personId, action: "login.removed", correlationId: actor.correlationId, metadata: { role: l.role } });
  });
}

async function endStaffAccess(tx: DbClient, actor: StaffActor, accountId: string): Promise<void> {
  await tx.query(`UPDATE role_grants SET revoked_at = NOW() WHERE account_id = $1 AND revoked_at IS NULL AND role IN ${MANAGED}`, [accountId]);
  await tx.query(`UPDATE sessions SET revoked_at = NOW() WHERE account_id = $1 AND revoked_at IS NULL`, [accountId]);
  const other = await tx.query(`SELECT 1 FROM role_grants WHERE account_id = $1 AND revoked_at IS NULL`, [accountId]);
  if (!other.rows[0]) await revokeAccountAccess(tx, { targetAccountId: accountId, actorAccountId: actor.accountId, reason: "Removed by staff", correlationId: actor.correlationId });
}
