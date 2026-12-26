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
});
