import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { DbClient } from "@/db/client";
import { recordAudit } from "./audit";
import { hasScopedAccess } from "./auth";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "text/plain",
]);

const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export type DocumentClassification =
  | "public_listing_media"
  | "inspection_photo"
  | "agreement"
  | "verification_evidence"
  | "work_order_evidence"
  | "invoice"
  | "statement"
  | "general";

export interface StorageAdapter {
  put(storageKey: string, data: Buffer): Promise<void>;
  get(storageKey: string): Promise<Buffer>;
}

export class LocalVaultAdapter implements StorageAdapter {
  constructor(private readonly rootDir = path.join(process.cwd(), ".vault")) {}

  private resolveSafePath(storageKey: string): string {
    const clean = storageKey.replace(/\\/g, "/");
    if (clean.includes("..") || path.isAbsolute(clean)) {
      throw new Error("INVALID_STORAGE_KEY");
    }
    const full = path.resolve(this.rootDir, clean);
    if (!full.startsWith(path.resolve(this.rootDir))) {
      throw new Error("INVALID_STORAGE_KEY");
    }
    return full;
  }

  async put(storageKey: string, data: Buffer): Promise<void> {
    const target = this.resolveSafePath(storageKey);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, data);
  }

  async get(storageKey: string): Promise<Buffer> {
    const target = this.resolveSafePath(storageKey);
    return fs.readFileSync(target);
  }
}

export async function uploadPrivateDocument(
  db: DbClient,
  vault: StorageAdapter,
  input: {
    classification: DocumentClassification;
    ownerEntityType: string;
    ownerEntityId: string;
    originalFilename: string;
    mimeType: string;
    bytes: Buffer;
    uploadedByAccountId: string;
    accessPolicy?: "private" | "public_approved";
    correlationId: string;
  }
): Promise<{ documentId: string; sha256: string; storageKey: string }> {
  if (!ALLOWED_MIME_TYPES.has(input.mimeType)) {
    throw new Error("UNSUPPORTED_FILE_TYPE");
  }
  if (input.bytes.length === 0 || input.bytes.length > MAX_SIZE_BYTES) {
    throw new Error("INVALID_FILE_SIZE");
  }

  const sha256 = crypto.createHash("sha256").update(input.bytes).digest("hex");
  const safeExt = path.extname(input.originalFilename).replace(/[^a-zA-Z0-9.]/g, "") || ".bin";
  const storageKey = `${input.classification}/${input.ownerEntityId}/${crypto.randomUUID()}${safeExt}`;

  await vault.put(storageKey, input.bytes);

  const docRes = await db.transaction(async (tx) => {
    const inserted = await tx.query<{ id: string }>(
      `INSERT INTO documents (
        classification, owner_entity_type, owner_entity_id, storage_key,
        original_filename, mime_type, size_bytes, sha256_hash, access_policy, uploaded_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING id`,
      [
        input.classification,
        input.ownerEntityType,
        input.ownerEntityId,
        storageKey,
        path.basename(input.originalFilename),
        input.mimeType,
        input.bytes.length,
        sha256,
        input.accessPolicy ?? "private",
        input.uploadedByAccountId,
      ]
    );

    await recordAudit(tx, {
      actorAccountId: input.uploadedByAccountId,
      entityType: "document",
      entityId: inserted.rows[0].id,
      action: "document.uploaded",
      correlationId: input.correlationId,
      metadata: {
        classification: input.classification,
        ownerEntityType: input.ownerEntityType,
        ownerEntityId: input.ownerEntityId,
        sizeBytes: input.bytes.length,
      },
    });

    return inserted.rows[0].id;
  });

  return { documentId: docRes, sha256, storageKey };
}

export async function retrieveAuthorizedDocument(
  db: DbClient,
  vault: StorageAdapter,
  input: {
    documentId: string;
    requestingAccountId: string | null;
    correlationId: string;
  }
): Promise<{ filename: string; mimeType: string; bytes: Buffer }> {
  const res = await db.query<{
    id: string;
    owner_entity_type: string;
    owner_entity_id: string;
    storage_key: string;
    original_filename: string;
    mime_type: string;
    access_policy: string;
    uploaded_by: string | null;
    deleted_at: string | null;
  }>(
    `SELECT id, owner_entity_type, owner_entity_id, storage_key,
            original_filename, mime_type, access_policy, uploaded_by, deleted_at
     FROM documents WHERE id = $1 LIMIT 1`,
    [input.documentId]
  );

  const doc = res.rows[0];
  if (!doc || doc.deleted_at) {
    throw new Error("DOCUMENT_NOT_FOUND");
  }

  if (doc.access_policy !== "public_approved") {
    if (!input.requestingAccountId) {
      throw new Error("FORBIDDEN");
    }
    const isAdmin = await hasScopedAccess(db, input.requestingAccountId, ["admin"]);
    const isUploader = doc.uploaded_by === input.requestingAccountId;
    let isEntityScoped = false;
    if (doc.owner_entity_type === "property") {
      isEntityScoped = await hasScopedAccess(db, input.requestingAccountId, ["owner", "owner_rep"], {
        scopeType: "property",
        scopeId: doc.owner_entity_id,
      });
    } else if (doc.owner_entity_type === "tenancy") {
      isEntityScoped = await hasScopedAccess(db, input.requestingAccountId, ["tenant", "owner", "owner_rep"], {
        scopeType: "tenancy",
        scopeId: doc.owner_entity_id,
      });
    } else if (doc.owner_entity_type === "work_order") {
      isEntityScoped = await hasScopedAccess(db, input.requestingAccountId, ["vendor_manager", "technician"], {
        scopeType: "work_order",
        scopeId: doc.owner_entity_id,
      });
    }

    if (!isAdmin && !isUploader && !isEntityScoped) {
      throw new Error("FORBIDDEN");
    }
  }

  const bytes = await vault.get(doc.storage_key);

  await recordAudit(db, {
    actorAccountId: input.requestingAccountId,
    entityType: "document",
    entityId: doc.id,
    action: "document.accessed",
    correlationId: input.correlationId,
  });

  return {
    filename: doc.original_filename,
    mimeType: doc.mime_type,
    bytes,
  };
}
