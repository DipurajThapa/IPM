import { beforeEach, describe, expect, it } from "vitest";
import { createDbClient, runMigrations, type DbClient } from "@/db/client";
import { acceptInvitation, authenticateWithPassword, inviteFirstAdmin, resolveSession } from "@/lib/auth";
import { inviteLogin, listLogins, removeLogin, resetLogin } from "@/lib/logins";

describe("staff add, reset and remove logins", () => {
  let db: DbClient;
  beforeEach(async () => { db = await createDbClient({ dataDir: "memory://" }); await runMigrations(db); });
  const accept = (rawToken: string, password: string) => acceptInvitation(db, { rawToken, password, correlationId: "c" });
  const signIn = (email: string, password: string) => authenticateWithPassword(db, { email, password, correlationId: "c" });

  it("ends access at once, kills unused links, and never lets you remove yourself", async () => {
    const first = await accept((await inviteFirstAdmin(db, { fullName: "First Staff", email: "first@example.com" })).rawToken, "LongEnough!123");
    const me = { accountId: first.accountId, correlationId: "c" };
    const invite = await inviteLogin(db, me, { fullName: "Second Staff", email: "second@example.com" });
    await expect(inviteLogin(db, me, { fullName: "Again", email: "first@example.com" })).rejects.toThrow("EMAIL_HAS_LOGIN");
    const second = await accept(invite.inviteToken, "LongEnough!123");
    const session = await signIn("second@example.com", "LongEnough!123");

    const unused = await resetLogin(db, me, { personId: second.personId });
    await removeLogin(db, me, { personId: second.personId });
    expect(await resolveSession(db, session.sessionToken)).toBeNull();
    await expect(signIn("second@example.com", "LongEnough!123")).rejects.toThrow("INVALID_CREDENTIALS");
    await expect(accept(unused.inviteToken, "Another!12345")).rejects.toThrow("INVITATION_EXPIRED");
    await expect(removeLogin(db, me, { personId: first.personId })).rejects.toThrow("CANNOT_REMOVE_YOURSELF");
    expect((await listLogins(db, me.accountId)).map((l) => l.email)).toEqual(["first@example.com"]);
  });

  it("removes a person completely after their email was corrected", async () => {
    const first = await accept((await inviteFirstAdmin(db, { fullName: "First Staff", email: "first@example.com" })).rawToken, "LongEnough!123");
    const me = { accountId: first.accountId, correlationId: "c" };
    const second = await accept((await inviteLogin(db, me, { fullName: "Second Staff", email: "old@example.com" })).inviteToken, "LongEnough!123");
    await db.query(`UPDATE persons SET email = 'new@example.com' WHERE id = $1`, [second.personId]);
    await expect(inviteLogin(db, me, { fullName: "Second Staff", email: "new@example.com" })).rejects.toThrow("EMAIL_HAS_LOGIN");

    const reset = await resetLogin(db, me, { personId: second.personId });
    // A second account for the same person, as an older link could have made.
    await db.query(`INSERT INTO accounts (person_id, email, password_hash) SELECT person_id, 'spare@example.com', password_hash FROM accounts WHERE id = $1`, [second.accountId]);
    await db.query(`INSERT INTO role_grants (account_id, role, scope_type) SELECT id, 'admin', 'global' FROM accounts WHERE email = 'spare@example.com'`);

    await removeLogin(db, me, { personId: second.personId });
    await expect(accept(reset.inviteToken, "Another!12345")).rejects.toThrow("INVITATION_EXPIRED");
    await expect(signIn("old@example.com", "LongEnough!123")).rejects.toThrow("INVALID_CREDENTIALS");
    await expect(signIn("spare@example.com", "LongEnough!123")).rejects.toThrow("INVALID_CREDENTIALS");
  });
});
