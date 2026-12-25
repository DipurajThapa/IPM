import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDbClient, runMigrations, type DbClient } from "@/db/client";
import {
  acceptInvitation,
  authenticateWithPassword,
  createPersonAndInvitation,
  hasScopedAccess,
  resolveSession,
  revokeAccountAccess,
  inviteFirstAdmin,
} from "@/lib/auth";
import { enqueueOutbox, processOutboxBatch } from "@/lib/outbox";
import { redactMetadata } from "@/lib/audit";
import {
  LocalVaultAdapter,
  retrieveAuthorizedDocument,
  uploadPrivateDocument,
} from "@/lib/vault";

describe("access, audit and file storage", () => {
  let db: DbClient;
  let vaultDir: string;
  let vault: LocalVaultAdapter;

  beforeEach(async () => {
    db = await createDbClient({ dataDir: "memory://" });
    await runMigrations(db);
    vaultDir = fs.mkdtempSync(path.join(os.tmpdir(), "ipm-vault-test-"));
    vault = new LocalVaultAdapter(vaultDir);
  });

  afterEach(async () => {
    if (db) await db.close();
    if (vaultDir) fs.rmSync(vaultDir, { recursive: true, force: true });
  });

  it("creates the first staff account once, and no second one that way", async () => {
    const first = await inviteFirstAdmin(db, { fullName: "First Staff", email: "first@example.com" });
    await acceptInvitation(db, { rawToken: first.rawToken, password: "LongEnough!123", correlationId: "first-1" });
    await expect(inviteFirstAdmin(db, { fullName: "Someone Else", email: "else@example.com" })).rejects.toThrow("already exists");
  });

  it("uses an invitation once, expires it, and limits each role to its own records", async () => {
    const propA = crypto.randomUUID();
    const propB = crypto.randomUUID();

    const inv = await createPersonAndInvitation(db, {
      fullName: "Asha Sen",
      email: "asha@example.com",
      role: "owner",
      scopeType: "property",
      scopeId: propA,
      correlationId: "corr-t21-1",
    });

    const accepted = await acceptInvitation(db, {
      rawToken: inv.rawToken,
      password: "StrongPassword!123",
      correlationId: "corr-t21-2",
    });

    // Single-use token cannot be reused
    await expect(
      acceptInvitation(db, {
        rawToken: inv.rawToken,
        password: "AnotherPassword!123",
        correlationId: "corr-t21-3",
      })
    ).rejects.toThrow("INVITATION_ALREADY_USED");

    // Scoped access: allowed for propA, denied for propB or global admin
    expect(
      await hasScopedAccess(db, accepted.accountId, ["owner"], {
        scopeType: "property",
        scopeId: propA,
      })
    ).toBe(true);

    expect(
      await hasScopedAccess(db, accepted.accountId, ["owner"], {
        scopeType: "property",
        scopeId: propB,
      })
    ).toBe(false);

    expect(await hasScopedAccess(db, accepted.accountId, ["admin"])).toBe(false);

    // Expired grant is denied
    await db.query(
      `UPDATE role_grants SET effective_until = NOW() - interval '1 minute' WHERE account_id = $1`,
      [accepted.accountId]
    );
    expect(
      await hasScopedAccess(db, accepted.accountId, ["owner"], {
        scopeType: "property",
        scopeId: propA,
      })
    ).toBe(false);
  });

  it("ends sign-ins and access when someone is removed", async () => {
    const adminInv = await createPersonAndInvitation(db, {
      fullName: "Admin User",
      email: "admin@ipm.local",
      role: "admin",
      scopeType: "global",
      correlationId: "corr-t22-1",
    });
    const adminAcc = await acceptInvitation(db, {
      rawToken: adminInv.rawToken,
      password: "AdminPass!123",
      correlationId: "corr-t22-2",
    });

    const userInv = await createPersonAndInvitation(db, {
      fullName: "Vendor Tech",
      email: "tech@vendor.local",
      role: "technician",
      scopeType: "work_order",
      scopeId: crypto.randomUUID(),
      correlationId: "corr-t22-3",
    });
    const userAcc = await acceptInvitation(db, {
      rawToken: userInv.rawToken,
      password: "TechPass!123",
      correlationId: "corr-t22-4",
    });

    const login = await authenticateWithPassword(db, {
      email: "tech@vendor.local",
      password: "TechPass!123",
      correlationId: "corr-t22-5",
    });

    expect(await resolveSession(db, login.sessionToken)).not.toBeNull();

    await revokeAccountAccess(db, {
      targetAccountId: userAcc.accountId,
      actorAccountId: adminAcc.accountId,
      reason: "Vendor offboarded",
      correlationId: "corr-t22-6",
    });

    expect(await resolveSession(db, login.sessionToken)).toBeNull();
    await expect(
      authenticateWithPassword(db, {
        email: "tech@vendor.local",
        password: "TechPass!123",
        correlationId: "corr-t22-7",
      })
    ).rejects.toThrow("INVALID_CREDENTIALS");
  });

  it("keeps private files apart, checks their type and verifies their contents", async () => {
    const propA = crypto.randomUUID();
    const ownerAInv = await createPersonAndInvitation(db, {
      fullName: "Owner A",
      email: "ownera@example.com",
      role: "owner",
      scopeType: "property",
      scopeId: propA,
      correlationId: "corr-t20-1",
    });
    const ownerA = await acceptInvitation(db, {
      rawToken: ownerAInv.rawToken,
      password: "OwnerAPass!123",
      correlationId: "corr-t20-2",
    });

    const ownerBInv = await createPersonAndInvitation(db, {
      fullName: "Owner B",
      email: "ownerb@example.com",
      role: "owner",
      scopeType: "property",
      scopeId: crypto.randomUUID(),
      correlationId: "corr-t20-3",
    });
    const ownerB = await acceptInvitation(db, {
      rawToken: ownerBInv.rawToken,
      password: "OwnerBPass!123",
      correlationId: "corr-t20-4",
    });

    // Reject unsupported file type
    await expect(
      uploadPrivateDocument(db, vault, {
        classification: "agreement",
        ownerEntityType: "property",
        ownerEntityId: propA,
        originalFilename: "malware.exe",
        mimeType: "application/x-msdownload",
        bytes: Buffer.from("bad"),
        uploadedByAccountId: ownerA.accountId,
        correlationId: "corr-t25-1",
      })
    ).rejects.toThrow("UNSUPPORTED_FILE_TYPE");

    // Reject path traversal in vault adapter
    await expect(vault.put("../../escape.txt", Buffer.from("nope"))).rejects.toThrow(
      "INVALID_STORAGE_KEY"
    );

    const payload = Buffer.from("Signed Management Agreement PDF Content");
    const uploaded = await uploadPrivateDocument(db, vault, {
      classification: "agreement",
      ownerEntityType: "property",
      ownerEntityId: propA,
      originalFilename: "agreement.pdf",
      mimeType: "application/pdf",
      bytes: payload,
      uploadedByAccountId: ownerA.accountId,
      correlationId: "corr-t20-5",
    });

    // Unauthenticated & unrelated owner denied
    await expect(
      retrieveAuthorizedDocument(db, vault, {
        documentId: uploaded.documentId,
        requestingAccountId: null,
        correlationId: "corr-t20-6",
      })
    ).rejects.toThrow("FORBIDDEN");

    await expect(
      retrieveAuthorizedDocument(db, vault, {
        documentId: uploaded.documentId,
        requestingAccountId: ownerB.accountId,
        correlationId: "corr-t20-7",
      })
    ).rejects.toThrow("FORBIDDEN");

    // Scoped owner succeeds and bytes match SHA-256
    const retrieved = await retrieveAuthorizedDocument(db, vault, {
      documentId: uploaded.documentId,
      requestingAccountId: ownerA.accountId,
      correlationId: "corr-t20-8",
    });
    const actualHash = crypto.createHash("sha256").update(retrieved.bytes).digest("hex");
    expect(actualHash).toBe(uploaded.sha256);
  });

  it("hides secrets in the audit trail and never sends a queued item twice", async () => {
    const clean = redactMetadata({
      email: "user@example.com",
      password: "secret",
      nested: { aadhaar: "1234-5678-9012", note: "ok" },
    });
    expect(clean.password).toBe("[REDACTED]");
    expect((clean.nested as Record<string, unknown>).aadhaar).toBe("[REDACTED]");
    expect((clean.nested as Record<string, unknown>).note).toBe("ok");

    const entityId = crypto.randomUUID();
    const first = await enqueueOutbox(db, {
      eventType: "lead.created",
      entityType: "lead",
      entityId,
      correlationId: "corr-out-1",
      idempotencyKey: `lead:${entityId}:v1`,
      payload: { source: "web" },
    });
    const duplicate = await enqueueOutbox(db, {
      eventType: "lead.created",
      entityType: "lead",
      entityId,
      correlationId: "corr-out-1",
      idempotencyKey: `lead:${entityId}:v1`,
      payload: { source: "web" },
    });

    expect(first).not.toBeNull();
    expect(duplicate).toBeNull();

    // Failing handler schedules retry, then quarantines at maxAttempts=2
    const res1 = await processOutboxBatch(
      db,
      {
        "lead.created": async () => {
          throw new Error("CRM_TIMEOUT");
        },
      },
      { maxAttempts: 2 }
    );
    expect(res1.retried).toBe(1);

    await db.query(`UPDATE outbox_events SET next_attempt_at = NOW() WHERE id = $1`, [first]);
    const res2 = await processOutboxBatch(
      db,
      {
        "lead.created": async () => {
          throw new Error("CRM_TIMEOUT");
        },
      },
      { maxAttempts: 2 }
    );
    expect(res2.quarantined).toBe(1);
  });
});
