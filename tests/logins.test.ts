import { loadOwnerFlats } from "@/lib/flats";
import { addOwnershipRecord, createComplex, createPropertyDraft, verifyOwnership } from "@/lib/properties";
import { addRep } from "@/lib/owner-onboarding";
import { registerAndApproveVendor } from "@/lib/service-ops";
import { beforeEach, describe, expect, it } from "vitest";
import { createDbClient, runMigrations, type DbClient } from "@/db/client";
import { acceptInvitation, authenticateWithPassword, createPersonAndInvitation, inviteFirstAdmin, isManager, resolveSession } from "@/lib/auth";
import { deskGuides, GUIDE_IMAGES, publicGuides, saveGuide } from "@/lib/guides";
import { inviteLogin, listLogins, removeLogin, resetLogin, setLoginLevel } from "@/lib/logins";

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

describe("manager and daily work levels, representatives and guides", () => {
  let db: DbClient;
  beforeEach(async () => { db = await createDbClient({ dataDir: "memory://" }); await runMigrations(db); });
  const accept = (rawToken: string) => acceptInvitation(db, { rawToken, password: "LongEnough!123", correlationId: "c" });

  it("stops daily-work staff taking over a colleague's login through an owner link", async () => {
    const boss = await accept((await inviteFirstAdmin(db, { fullName: "First Staff", email: "first@example.com" })).rawToken);
    const me = { accountId: boss.accountId, correlationId: "c" };
    const junior = await accept((await inviteLogin(db, me, { fullName: "Junior Staff", email: "junior@example.com", dailyOnly: true })).inviteToken);
    expect(await isManager(db, boss.accountId)).toBe(true);
    expect(await isManager(db, junior.accountId)).toBe(false);
    await expect(createPersonAndInvitation(db, { fullName: "First Staff", email: "first@example.com", role: "owner", scopeType: "property", scopeId: boss.personId, createdByAccountId: junior.accountId, correlationId: "c" })).rejects.toThrow("EMAIL_HAS_LOGIN");
    const { organisationId } = await registerAndApproveVendor(db, { legalName: "Fix Co", displayName: "Fix Co", serviceCategories: ["plumbing"], coverageLocalities: ["Joka"], adminAccountId: me.accountId, correlationId: "c" });
    await accept((await inviteLogin(db, me, { fullName: "Fixer", email: "fixer@example.com", organisationId })).inviteToken);
    await expect(createPersonAndInvitation(db, { fullName: "Fixer", email: "fixer@example.com", role: "owner", scopeType: "property", scopeId: boss.personId, createdByAccountId: junior.accountId, correlationId: "c" })).rejects.toThrow("EMAIL_HAS_LOGIN");
    // A link made before the address belonged to staff is dead, even if its time were put back.
    const ownerLink = { fullName: "New Colleague", email: "new@example.com", role: "owner" as const, scopeType: "property" as const, scopeId: boss.personId, createdByAccountId: junior.accountId, correlationId: "c" };
    const early = await createPersonAndInvitation(db, ownerLink);
    const staffLink = await inviteLogin(db, me, { fullName: "New Colleague", email: "new@example.com" });
    await expect(createPersonAndInvitation(db, ownerLink)).rejects.toThrow("EMAIL_HAS_LOGIN");
    await expect(accept(early.rawToken)).rejects.toThrow("INVITATION_EXPIRED");
    await accept(staffLink.inviteToken);
    await db.query(`UPDATE invitations SET expires_at = NOW() + INTERVAL '1 hour' WHERE id = $1`, [early.invitationId]);
    await expect(accept(early.rawToken)).rejects.toThrow("EMAIL_HAS_LOGIN");

    await setLoginLevel(db, me, { personId: junior.personId, dailyOnly: false });
    expect(await isManager(db, junior.accountId)).toBe(true);
    await expect(setLoginLevel(db, me, { personId: boss.personId, dailyOnly: true })).rejects.toThrow("CANNOT_CHANGE_YOURSELF");
  });

  it("shows an unchecked representative nothing of the owner's", async () => {
    const me = { accountId: (await accept((await inviteFirstAdmin(db, { fullName: "First Staff", email: "first@example.com" })).rawToken)).accountId, correlationId: "c" };
    const by = { actorAccountId: me.accountId, correlationId: "c" };
    const { complexId } = await createComplex(db, { name: "Rep Court", locality: "Joka", addressLine: "Joka", ...by });
    const { propertyId } = await createPropertyDraft(db, { complexId, privateUnitRef: "R-1", bhk: 2, furnishing: "unfurnished", ...by });
    const invite = (email: string, role: "owner" | "owner_rep") => createPersonAndInvitation(db, { fullName: email, email, role, scopeType: "property", scopeId: propertyId, correlationId: "c" });
    const owner = await invite("owner@example.com", "owner");
    await addOwnershipRecord(db, { propertyId, personId: owner.personId, relationshipType: "owner", ...by });
    const rep = await accept((await invite("rep@example.com", "owner_rep")).rawToken);
    await addOwnershipRecord(db, { propertyId, personId: rep.personId, relationshipType: "authorised_rep", ...by });
    const [flat] = await loadOwnerFlats(db, rep);
    expect(flat.owner?.person_id).toBe(rep.personId);
  });

  it("ends a representative with the owner they acted for", async () => {
    const me = { accountId: (await accept((await inviteFirstAdmin(db, { fullName: "First Staff", email: "first@example.com" })).rawToken)).accountId, correlationId: "c" };
    const by = { actorAccountId: me.accountId, correlationId: "c" };
    const { complexId } = await createComplex(db, { name: "Rep House", locality: "Joka", addressLine: "Joka", ...by });
    const { propertyId } = await createPropertyDraft(db, { complexId, privateUnitRef: "R-2", bhk: 2, furnishing: "unfurnished", ...by });
    const owner = await createPersonAndInvitation(db, { fullName: "Old Owner", email: "old@example.com", role: "owner", scopeType: "property", scopeId: propertyId, correlationId: "c" });
    const { ownershipId } = await addOwnershipRecord(db, { propertyId, personId: owner.personId, relationshipType: "owner", ...by });
    await verifyOwnership(db, { ownershipId, decision: "verified", verifierAccountId: me.accountId, correlationId: "c" });
    const rep = await accept((await addRep(db, me, { propertyId, fullName: "Cousin", email: "cousin@example.com" })).inviteToken!);
    expect(await loadOwnerFlats(db, rep)).toHaveLength(1);
    await verifyOwnership(db, { ownershipId, decision: "rejected", verifierAccountId: me.accountId, correlationId: "c" });
    expect(await loadOwnerFlats(db, rep)).toHaveLength(0);
  });

  it("shows a new guide only when published, and can hide a built-in one", async () => {
    const me = { accountId: (await accept((await inviteFirstAdmin(db, { fullName: "First Staff", email: "first@example.com" })).rawToken)).accountId, correlationId: "c" };
    const before = await publicGuides(db);
    const draft = { title: "Keys and handover", summary: "What to hand over on the day.", body: "## Keys\n\n- Count them\n- Label them\n\nWrite it all down on the day.", image: GUIDE_IMAGES[0][0], published: false };
    const { slug } = await saveGuide(db, me, draft);
    expect(await publicGuides(db)).toHaveLength(before.length);
    await saveGuide(db, me, { ...draft, slug, published: true });
    expect((await publicGuides(db))[0]).toMatchObject({ slug: "keys-and-handover", sections: [{ heading: "Keys" }] });
    const built = (await deskGuides(db)).find((g) => g.slug === before[0].slug)!;
    await saveGuide(db, me, { ...built, published: false });
    expect((await publicGuides(db)).map((g) => g.slug)).not.toContain(before[0].slug);
  });
});
