import crypto from "crypto";
import bcrypt from "bcryptjs";
import type { DbClient } from "@/db/client";
import { recordAudit } from "./audit";
import { startLogin } from "./rate-limit";

export type Role =
  | "visitor"
  | "applicant"
  | "owner"
  | "owner_rep"
  | "tenant"
  | "vendor_manager"
  | "technician"
  | "admin"
  | "integration_service";

export type ScopeType = "global" | "organisation" | "property" | "tenancy" | "work_order";

export interface AuthSession {
  sessionId: string;
  accountId: string;
  personId: string;
  email: string;
  fullName: string;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/** Roles whose login only a manager may hand out or reset. */
export const STAFF_ROLES = "('admin', 'vendor_manager', 'technician')";

async function staffLoginId(db: DbClient, email: string): Promise<string | undefined> {
  const res = await db.query<{ id: string }>(
    `SELECT a.id FROM accounts a JOIN role_grants rg ON rg.account_id = a.id AND rg.role IN ${STAFF_ROLES} AND rg.revoked_at IS NULL
     WHERE LOWER(a.email) = LOWER($1) AND a.status = 'active' LIMIT 1`,
    [email]
  );
  return res.rows[0]?.id;
}

export async function createPersonAndInvitation(
  db: DbClient,
  input: {
    fullName: string;
    email: string;
    phone?: string;
    role: Exclude<Role, "visitor">;
    scopeType: ScopeType;
    scopeId?: string | null;
    expiresInHours?: number;
    createdByAccountId?: string | null;
    /** Ties the link to a known person, whose contact email may since have changed. */
    personId?: string;
    correlationId: string;
  }
): Promise<{ personId: string; invitationId: string; rawToken: string }> {
  const rawToken = generateOpaqueToken();
  const tokenHash = hashToken(rawToken);
  const expiresHours = input.expiresInHours ?? 48;

  return db.transaction(async (tx) => {
    // A link sets the password of the login with its email, so only a manager may make one for a staff or repairer login.
    if (input.createdByAccountId && !(await isManager(tx, input.createdByAccountId))) {
      const staffId = await staffLoginId(tx, input.email);
      const waiting = await tx.query(
        `SELECT 1 FROM invitations WHERE LOWER(email) = LOWER($1) AND role IN ${STAFF_ROLES} AND used_at IS NULL AND expires_at > NOW()`,
        [input.email]
      );
      if ((staffId && staffId !== input.createdByAccountId) || waiting.rows.length) throw new Error("EMAIL_HAS_LOGIN");
    }
    // A staff link replaces every other unused link to that email, whoever made it.
    if (["admin", "vendor_manager", "technician"].includes(input.role)) {
      await tx.query(`UPDATE invitations SET expires_at = NOW() WHERE LOWER(email) = LOWER($1) AND used_at IS NULL AND expires_at > NOW()`, [input.email]);
    }

    const existingPerson = input.personId
      ? { rows: [{ id: input.personId }] }
      : await tx.query<{ id: string }>(`SELECT id FROM persons WHERE LOWER(email) = LOWER($1) AND status = 'active' LIMIT 1`, [input.email]);

    let personId: string;
    if (existingPerson.rows[0]) {
      personId = existingPerson.rows[0].id;
    } else {
      const inserted = await tx.query<{ id: string }>(
        `INSERT INTO persons (full_name, email, phone) VALUES ($1, $2, $3) RETURNING id`,
        [input.fullName, input.email, input.phone ?? null]
      );
      personId = inserted.rows[0].id;
    }

    const inv = await tx.query<{ id: string }>(
      `INSERT INTO invitations (
        person_id, email, token_hash, role, scope_type, scope_id, expires_at, created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, NOW() + ($7 || ' hours')::interval, $8)
      RETURNING id`,
      [
        personId,
        input.email,
        tokenHash,
        input.role,
        input.scopeType,
        input.scopeId ?? null,
        String(expiresHours),
        input.createdByAccountId ?? null,
      ]
    );

    await recordAudit(tx, {
      actorAccountId: input.createdByAccountId ?? null,
      entityType: "invitation",
      entityId: inv.rows[0].id,
      action: "invitation.created",
      correlationId: input.correlationId,
      metadata: { role: input.role, scopeType: input.scopeType, scopeId: input.scopeId ?? null },
    });

    return { personId, invitationId: inv.rows[0].id, rawToken };
  });
}

/** One link opens every flat this person owns or rents, because a newer link replaces the older ones. */
async function grantOwnHomes(tx: DbClient, accountId: string, personId: string): Promise<void> {
  await tx.query(
    `INSERT INTO role_grants (account_id, role, scope_type, scope_id)
     SELECT $1::uuid, home.role, home.scope_type, home.scope_id FROM (
       SELECT DISTINCT CASE WHEN o.relationship_type = 'owner' THEN 'owner' ELSE 'owner_rep' END AS role, 'property' AS scope_type, o.property_id AS scope_id
       FROM ownerships o JOIN properties p ON p.id = o.property_id
       WHERE o.person_id = $2::uuid AND o.verification_status <> 'rejected' AND (o.valid_until IS NULL OR o.valid_until > NOW()) AND p.occupancy_status <> 'archived'
       UNION
       SELECT 'tenant', 'tenancy', tp.tenancy_id FROM tenancy_parties tp JOIN tenancies t ON t.id = tp.tenancy_id
       WHERE tp.person_id = $2::uuid AND t.status NOT IN ('move_in_pending', 'voided')
     ) home
     WHERE NOT EXISTS (
       SELECT 1 FROM role_grants rg WHERE rg.account_id = $1::uuid AND rg.role = home.role AND rg.scope_type = home.scope_type AND rg.scope_id = home.scope_id AND rg.revoked_at IS NULL
     )`,
    [accountId, personId]
  );
}

export async function acceptInvitation(
  db: DbClient,
  input: { rawToken: string; password: string; correlationId: string }
): Promise<{ accountId: string; personId: string; role: Role; email: string }> {
  const tokenHash = hashToken(input.rawToken);
  const passwordHash = await hashPassword(input.password);

  return db.transaction(async (tx) => {
    const invRes = await tx.query<{
      id: string;
      person_id: string;
      email: string;
      role: Role;
      scope_type: ScopeType;
      scope_id: string | null;
      expires_at: string;
      used_at: string | null;
      created_by: string | null;
    }>(
      `SELECT id, person_id, email, role, scope_type, scope_id, expires_at, used_at, created_by
       FROM invitations WHERE token_hash = $1 LIMIT 1`,
      [tokenHash]
    );

    const inv = invRes.rows[0];
    if (!inv) throw new Error("INVALID_INVITATION");
    if (inv.used_at) throw new Error("INVITATION_ALREADY_USED");
    if (new Date(inv.expires_at).getTime() <= Date.now()) throw new Error("INVITATION_EXPIRED");

    // Claim the link in one step: a removal or a second use may have landed since it was read.
    const claimed = await tx.query<{ role: Role; scope_id: string | null }>(
      `UPDATE invitations SET used_at = NOW() WHERE id = $1 AND used_at IS NULL AND expires_at > clock_timestamp() RETURNING role, scope_id`,
      [inv.id]
    );
    if (!claimed.rows[0]) throw new Error("INVITATION_EXPIRED");
    // A change of ownership can re-point an unused link, so grant what it says now.
    Object.assign(inv, claimed.rows[0]);

    const existingAcc = await tx.query<{ id: string }>(
      `SELECT id FROM accounts WHERE LOWER(email) = LOWER($1) LIMIT 1`,
      [inv.email]
    );

    // Checked again here: the email may have become a staff login after the link was made.
    const staffId = await staffLoginId(tx, inv.email);
    if (staffId && inv.created_by && inv.created_by !== staffId && !(await isManager(tx, inv.created_by))) throw new Error("EMAIL_HAS_LOGIN");

    let accountId: string;
    if (existingAcc.rows[0]) {
      accountId = existingAcc.rows[0].id;
      await tx.query(
        `UPDATE accounts SET password_hash = $2, status = 'active', updated_at = NOW(), version = version + 1 WHERE id = $1`,
        [accountId, passwordHash]
      );
      // The link also serves as a password reset, so anyone still signed in with the old password is signed out.
      await tx.query(`UPDATE sessions SET revoked_at = NOW() WHERE account_id = $1 AND revoked_at IS NULL`, [accountId]);
    } else {
      const acc = await tx.query<{ id: string }>(
        `INSERT INTO accounts (person_id, email, password_hash, status) VALUES ($1, $2, $3, 'active') RETURNING id`,
        [inv.person_id, inv.email, passwordHash]
      );
      accountId = acc.rows[0].id;
    }

    await tx.query(
      `INSERT INTO role_grants (account_id, role, scope_type, scope_id)
       SELECT $1::uuid, $2::text, $3::text, $4::uuid
       WHERE NOT EXISTS (
         SELECT 1 FROM role_grants
         WHERE account_id = $1::uuid AND role = $2::text AND scope_type = $3::text
           AND scope_id IS NOT DISTINCT FROM $4::uuid AND revoked_at IS NULL
       )`,
      [accountId, inv.role, inv.scope_type, inv.scope_id]
    );
    await grantOwnHomes(tx, accountId, inv.person_id);

    await recordAudit(tx, {
      actorAccountId: accountId,
      actorRole: inv.role,
      scopeType: inv.scope_type,
      scopeId: inv.scope_id,
      entityType: "account",
      entityId: accountId,
      action: "invitation.accepted",
      correlationId: input.correlationId,
    });

    return { accountId, personId: inv.person_id, role: inv.role, email: inv.email };
  });
}

export async function authenticateWithPassword(
  db: DbClient,
  input: { email: string; password: string; ipAddress?: string; userAgent?: string; correlationId: string }
): Promise<{ sessionToken: string; accountId: string; personId: string }> {
  const emailHash = hashToken(input.email.trim().toLowerCase());
  const attempt = await startLogin(db, emailHash, input.ipAddress);

  const accRes = await db.query<{
    id: string;
    person_id: string;
    password_hash: string;
    status: string;
  }>(
    `SELECT id, person_id, password_hash, status FROM accounts WHERE LOWER(email) = LOWER($1) LIMIT 1`,
    [input.email]
  );

  const acc = accRes.rows[0];
  const ok = acc?.status === "active" && (await verifyPassword(input.password, acc.password_hash));
  if (!ok) {
    await recordAudit(db, {
      entityType: "session",
      action: "auth.login_failed",
      correlationId: input.correlationId,
      metadata: { emailHash },
    });
    throw new Error("INVALID_CREDENTIALS");
  }
  await attempt.succeeded();

  const sessionToken = generateOpaqueToken();
  const tokenHash = hashToken(sessionToken);

  await db.transaction(async (tx) => {
    await tx.query(
      `INSERT INTO sessions (account_id, token_hash, expires_at, ip_address, user_agent)
       VALUES ($1, $2, NOW() + interval '7 days', $3, $4)`,
      [acc.id, tokenHash, input.ipAddress ?? null, input.userAgent ?? null]
    );
    await tx.query(`UPDATE accounts SET last_login_at = NOW() WHERE id = $1`, [acc.id]);
    await recordAudit(tx, {
      actorAccountId: acc.id,
      entityType: "session",
      entityId: acc.id,
      action: "auth.login",
      correlationId: input.correlationId,
    });
  });

  return { sessionToken, accountId: acc.id, personId: acc.person_id };
}

export async function resolveSession(db: DbClient, rawToken: string | undefined | null): Promise<AuthSession | null> {
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const res = await db.query<{
    session_id: string;
    account_id: string;
    person_id: string;
    email: string;
    full_name: string;
  }>(
    `SELECT s.id AS session_id, a.id AS account_id, a.person_id, a.email, p.full_name
     FROM sessions s
     JOIN accounts a ON a.id = s.account_id
     JOIN persons p ON p.id = a.person_id
     WHERE s.token_hash = $1
       AND s.revoked_at IS NULL
       AND s.expires_at > NOW()
       AND a.status = 'active'
     LIMIT 1`,
    [tokenHash]
  );

  const row = res.rows[0];
  if (!row) return null;
  return {
    sessionId: row.session_id,
    accountId: row.account_id,
    personId: row.person_id,
    email: row.email,
    fullName: row.full_name,
  };
}

export async function hasAnyActiveRole(
  db: DbClient,
  accountId: string,
  allowedRoles: Role[]
): Promise<boolean> {
  if (allowedRoles.length === 0) return false;
  const res = await db.query<{ role: Role }>(
    `SELECT role FROM role_grants
     WHERE account_id = $1
       AND revoked_at IS NULL
       AND effective_from <= NOW()
       AND (effective_until IS NULL OR effective_until > NOW())`,
    [accountId]
  );
  return res.rows.some((r) => allowedRoles.includes(r.role));
}

/** Roles that open a page. Someone who has moved out keeps their home page, to see what happened to the deposit. */
export async function pageRoles(db: DbClient, accountId: string, personId: string): Promise<string[]> {
  const res = await db.query<{ role: string }>(
    `SELECT role FROM role_grants WHERE account_id = $1 AND revoked_at IS NULL AND effective_from <= NOW() AND (effective_until IS NULL OR effective_until > NOW())
     UNION SELECT 'tenant' FROM tenancy_parties tp JOIN tenancies t ON t.id = tp.tenancy_id WHERE tp.person_id = $2 AND t.status = 'ended'`,
    [accountId, personId]
  );
  return res.rows.map((r) => r.role);
}

export async function hasScopedAccess(
  db: DbClient,
  accountId: string,
  allowedRoles: Role[],
  scope?: { scopeType: ScopeType; scopeId?: string | null }
): Promise<boolean> {
  if (allowedRoles.length === 0) return false;

  const res = await db.query<{ role: Role; scope_type: ScopeType; scope_id: string | null }>(
    `SELECT role, scope_type, scope_id
     FROM role_grants
     WHERE account_id = $1
       AND revoked_at IS NULL
       AND effective_from <= NOW()
       AND (effective_until IS NULL OR effective_until > NOW())`,
    [accountId]
  );

  for (const g of res.rows) {
    if (!allowedRoles.includes(g.role)) continue;
    if (g.role === "admin" && g.scope_type === "global") return true;
    if (!scope || scope.scopeType === "global") {
      if (g.scope_type === "global") return true;
      continue;
    }
    if (g.scope_type === scope.scopeType && g.scope_id === (scope.scopeId ?? null)) {
      return true;
    }
  }
  return false;
}

/** A manager is a staff member who is not marked for daily work only. */
export async function isManager(db: DbClient, accountId: string): Promise<boolean> {
  if (!(await hasScopedAccess(db, accountId, ["admin"]))) return false;
  const res = await db.query(`SELECT 1 FROM accounts a JOIN persons p ON p.id = a.person_id WHERE a.id = $1 AND NOT p.desk_limited`, [accountId]);
  return res.rows.length > 0;
}

export async function revokeAccountAccess(
  db: DbClient,
  input: { targetAccountId: string; actorAccountId: string; reason: string; correlationId: string }
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.query(`UPDATE sessions SET revoked_at = NOW() WHERE account_id = $1 AND revoked_at IS NULL`, [
      input.targetAccountId,
    ]);
    await tx.query(`UPDATE role_grants SET revoked_at = NOW() WHERE account_id = $1 AND revoked_at IS NULL`, [
      input.targetAccountId,
    ]);
    await tx.query(
      `UPDATE accounts SET status = 'revoked', updated_at = NOW(), version = version + 1 WHERE id = $1`,
      [input.targetAccountId]
    );
    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      entityType: "account",
      entityId: input.targetAccountId,
      action: "account.access_revoked",
      correlationId: input.correlationId,
      metadata: { reason: input.reason },
    });
  });
}

/** The first staff sign-in on a new database. Every later one is invited by someone already signed in. */
export async function inviteFirstAdmin(db: DbClient, input: { fullName: string; email: string }) {
  const staff = await db.query(`SELECT 1 FROM role_grants WHERE role = 'admin' AND revoked_at IS NULL LIMIT 1`);
  if (staff.rows[0]) throw new Error("A staff account already exists. Ask that person to invite you.");
  return createPersonAndInvitation(db, { ...input, role: "admin", scopeType: "global", correlationId: "first-admin" });
}
