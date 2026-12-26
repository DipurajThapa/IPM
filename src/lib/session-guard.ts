import { cookies } from "next/headers";
import { getDb, type DbClient } from "@/db/client";
import {
  hasAnyActiveRole,
  hasScopedAccess,
  isManager,
  resolveSession,
  type AuthSession,
  type Role,
} from "@/lib/auth";
import { ApiError } from "@/lib/api-helpers";

export async function requireSession(): Promise<{ db: DbClient; session: AuthSession }> {
  const cookieStore = await cookies();
  const db = await getDb();
  const session = await resolveSession(db, cookieStore.get("ipm_session")?.value);
  if (!session) {
    throw new ApiError(401, "UNAUTHORIZED", "Authentication required.");
  }
  return { db, session };
}

export async function requireAdmin(): Promise<{ db: DbClient; session: AuthSession }> {
  const { db, session } = await requireSession();
  const ok = await hasScopedAccess(db, session.accountId, ["admin"]);
  if (!ok) {
    throw new ApiError(403, "FORBIDDEN", "Admin access required.");
  }
  return { db, session };
}

export async function requireManager(): Promise<{ db: DbClient; session: AuthSession }> {
  const { db, session } = await requireSession();
  if (!(await isManager(db, session.accountId))) throw new ApiError(403, "FORBIDDEN", "Only a manager can do this.");
  return { db, session };
}

export async function requireAnyRole(
  allowedRoles: Role[]
): Promise<{ db: DbClient; session: AuthSession }> {
  const { db, session } = await requireSession();
  const ok = await hasAnyActiveRole(db, session.accountId, allowedRoles);
  if (!ok) {
    throw new ApiError(403, "FORBIDDEN", "Insufficient role permissions.");
  }
  return { db, session };
}
