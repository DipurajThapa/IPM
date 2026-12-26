import { listingPhotosChanged } from "@/lib/listings";
import { canUseFiles } from "@/lib/attachments";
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
const S3_TIMEOUT_MS = 30_000;

const STARTS: Record<string, string> = { "image/jpeg": "ffd8ff", "image/png": "89504e47", "image/webp": "52494646", "application/pdf": "25504446" };

/** Whether the first bytes match the kind of file named. */
export const isWhatItSays = (mimeType: string, bytes: Buffer) => !STARTS[mimeType] || bytes.toString("hex", 0, 4).startsWith(STARTS[mimeType]);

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
  delete(storageKey: string): Promise<void>;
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

  async delete(storageKey: string): Promise<void> {
    fs.rmSync(this.resolveSafePath(storageKey), { force: true });
  }
}

/**
 * Dependency-free AWS SigV4 S3-compatible private storage adapter
 * (supports Cloudflare R2, AWS S3, Backblaze B2, and MinIO).
 */
export class S3StorageAdapter implements StorageAdapter {
  constructor(
    private readonly config: {
      bucket: string;
      endpoint: string;
      accessKeyId: string;
      secretAccessKey: string;
      region?: string;
    }
  ) {}

  private signRequest(method: "GET" | "PUT" | "DELETE", storageKey: string, payloadHash: string) {
    const cleanKey = storageKey.replace(/^\/+/, "");
    if (cleanKey.includes("..")) {
      throw new Error("INVALID_STORAGE_KEY");
    }
    const base = this.config.endpoint.replace(/\/+$/, "");
    const url = new URL(`${base}/${this.config.bucket}/${cleanKey}`);
    const region = this.config.region ?? "auto";
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = amzDate.slice(0, 8);
    const canonicalHeaders = `host:${url.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
    const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
    const canonicalRequest = [
      method,
      url.pathname,
      "",
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join("\n");

    const scope = `${dateStamp}/${region}/s3/aws4_request`;
    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      scope,
      crypto.createHash("sha256").update(canonicalRequest).digest("hex"),
    ].join("\n");

    const hmac = (key: Buffer | string, data: string) =>
      crypto.createHmac("sha256", key).update(data).digest();
    const kDate = hmac(`AWS4${this.config.secretAccessKey}`, dateStamp);
    const kRegion = hmac(kDate, region);
    const kService = hmac(kRegion, "s3");
    const kSigning = hmac(kService, "aws4_request");
    const signature = crypto.createHmac("sha256", kSigning).update(stringToSign).digest("hex");

    return {
      url: url.toString(),
      headers: {
        "x-amz-date": amzDate,
        "x-amz-content-sha256": payloadHash,
        Authorization: `AWS4-HMAC-SHA256 Credential=${this.config.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
      },
    };
  }

  async put(storageKey: string, data: Buffer): Promise<void> {
    const payloadHash = crypto.createHash("sha256").update(data).digest("hex");
    const signed = this.signRequest("PUT", storageKey, payloadHash);
    const res = await fetch(signed.url, {
      method: "PUT",
      signal: AbortSignal.timeout(S3_TIMEOUT_MS),
      headers: {
        ...signed.headers,
        "Content-Length": String(data.byteLength),
      },
      body: new Uint8Array(data),
    });
    if (!res.ok) {
      throw new Error(`S3_PUT_FAILED: HTTP ${res.status}`);
    }
  }

  async delete(storageKey: string): Promise<void> {
    const signed = this.signRequest("DELETE", storageKey, crypto.createHash("sha256").update("").digest("hex"));
    const res = await fetch(signed.url, { method: "DELETE", headers: signed.headers, signal: AbortSignal.timeout(S3_TIMEOUT_MS) });
    if (!res.ok && res.status !== 404) throw new Error(`S3_DELETE_FAILED: HTTP ${res.status}`);
  }

  async get(storageKey: string): Promise<Buffer> {
    const emptyHash = crypto.createHash("sha256").update("").digest("hex");
    const signed = this.signRequest("GET", storageKey, emptyHash);
    const res = await fetch(signed.url, {
      method: "GET",
      signal: AbortSignal.timeout(S3_TIMEOUT_MS),
      headers: signed.headers,
    });
    if (res.status === 404) {
      throw new Error("DOCUMENT_NOT_FOUND");
    }
    if (!res.ok) {
      throw new Error(`S3_GET_FAILED: HTTP ${res.status}`);
    }
    const arrayBuffer = await res.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }
}

export function createVaultAdapterFromEnv(): StorageAdapter {
  const bucket = process.env.S3_BUCKET;
  const endpoint = process.env.S3_ENDPOINT;
  const accessKeyId = process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;

  if (bucket && endpoint && accessKeyId && secretAccessKey) {
    return new S3StorageAdapter({
      bucket,
      endpoint,
      accessKeyId,
      secretAccessKey,
      region: process.env.S3_REGION ?? "auto",
    });
  }

  const vaultDir = process.env.IPM_VAULT_DIR;
  if (process.env.IPM_ENV === "production" && !vaultDir) {
    throw new Error(
      "VAULT_STORAGE_CONFIG_MISSING_IN_PRODUCTION: Configure S3_* or explicit IPM_VAULT_DIR when IPM_ENV=production."
    );
  }
  return new LocalVaultAdapter(vaultDir ?? path.join(process.cwd(), ".vault"));
}

/** "erase-pending" tells the purge to destroy a stored file, so no uploader may give their file that name. */
export const keptName = (name: string) => {
  const base = path.basename(name);
  return base === "erase-pending" ? `file-${base}` : base;
};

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
    /** Null for papers an applicant sends with their application. */
    uploadedByAccountId: string | null;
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
        keptName(input.originalFilename),
        input.mimeType,
        input.bytes.length,
        sha256,
        input.accessPolicy ?? "private",
        input.uploadedByAccountId,
      ]
    );

    if (input.ownerEntityType === "listing") await listingPhotosChanged(tx, input.ownerEntityId);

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

/** The signed rent agreement of a tenancy, never the owner's own agreement with Ibhan. */
const RENT_AGREEMENT = `NOT EXISTS (SELECT 1 FROM management_agreements own WHERE own.signed_document_id = d.id)
  AND EXISTS (SELECT 1 FROM tenancies t WHERE t.agreement_document_id = d.id AND t.property_id = d.owner_entity_id`;

async function isTenantsAgreement(db: DbClient, accountId: string, documentId: string): Promise<boolean> {
  const res = await db.query(
    `SELECT 1 FROM documents d WHERE d.id = $2 AND ${RENT_AGREEMENT}
       AND EXISTS (SELECT 1 FROM tenancy_parties tp JOIN accounts a ON a.person_id = tp.person_id WHERE tp.tenancy_id = t.id AND a.id = $1 AND t.status NOT IN ('move_in_pending', 'voided')))`,
    [accountId, documentId]
  );
  return res.rows.length > 0;
}

/** A repairer opens what belongs to a job given to their own firm. */
async function isOwnFirmsJob(db: DbClient, accountId: string, workOrderId: string): Promise<boolean> {
  const res = await db.query(
    `SELECT 1 FROM work_orders w JOIN vendors v ON v.id = w.vendor_id AND v.status = 'active'
       JOIN role_grants rg ON rg.scope_type = 'organisation' AND rg.scope_id = v.organisation_id
     WHERE w.id = $1 AND rg.account_id = $2 AND rg.role = 'vendor_manager' AND rg.revoked_at IS NULL AND (rg.effective_until IS NULL OR rg.effective_until > NOW())`,
    [workOrderId, accountId]
  );
  return res.rows.length > 0;
}

/** The bill behind a deduction is the owner's to see, once their ownership of that flat is proved. */
async function isOwnersBill(db: DbClient, accountId: string, documentId: string): Promise<boolean> {
  const res = await db.query<{ property_id: string }>(
    `SELECT w.property_id FROM documents d JOIN work_orders w ON w.id = d.owner_entity_id
       JOIN ownerships o ON o.property_id = w.property_id AND o.verification_status = 'verified'
       JOIN accounts a ON a.person_id = o.person_id
     WHERE d.id = $2 AND a.id = $1 AND d.classification = 'invoice'`,
    [accountId, documentId]
  );
  const flat = res.rows[0];
  return Boolean(flat) && hasScopedAccess(db, accountId, ["owner", "owner_rep"], { scopeType: "property", scopeId: flat.property_id });
}

/** Papers on a flat an owner may open: their own uploads, their own signed agreement, and the flat's other papers once ownership is proved. */
export async function ownerPaperIds(db: DbClient, accountId: string, propertyIds: string[]): Promise<Set<string>> {
  const res = await db.query<{ id: string }>(
    `SELECT d.id FROM documents d JOIN accounts a ON a.id = $1
     WHERE d.owner_entity_type = 'property' AND d.owner_entity_id = ANY($2::uuid[]) AND d.deleted_at IS NULL
       AND (d.uploaded_by = a.id
         OR EXISTS (SELECT 1 FROM management_agreements m WHERE m.signed_document_id = d.id AND m.owner_person_id = a.person_id)
         OR ((d.classification NOT IN ('verification_evidence', 'agreement') OR (d.classification = 'agreement' AND ${RENT_AGREEMENT})))
           AND EXISTS (SELECT 1 FROM ownerships o WHERE o.property_id = d.owner_entity_id AND o.person_id = a.person_id
             AND o.verification_status = 'verified' AND (o.valid_until IS NULL OR o.valid_until > NOW()))))`,
    [accountId, propertyIds]
  );
  return new Set(res.rows.map((r) => r.id));
}

export async function retrieveAuthorizedDocument(
  db: DbClient,
  vault: StorageAdapter,
  input: {
    documentId: string;
    requestingAccountId: string | null;
    correlationId: string;
  }
): Promise<{ filename: string; mimeType: string; bytes: Buffer; isPublic: boolean }> {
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
    let isEntityScoped = false;
    if (doc.owner_entity_type === "property") {
      isEntityScoped = await hasScopedAccess(db, input.requestingAccountId, ["owner", "owner_rep"], {
        scopeType: "property",
        scopeId: doc.owner_entity_id,
      }) && (await ownerPaperIds(db, input.requestingAccountId, [doc.owner_entity_id])).has(doc.id)
        || (await isTenantsAgreement(db, input.requestingAccountId, doc.id));
    } else if (doc.owner_entity_type === "tenancy" || doc.owner_entity_type === "request" || doc.owner_entity_type === "statement") {
      isEntityScoped = await canUseFiles(db, input.requestingAccountId, doc.owner_entity_type, doc.owner_entity_id);
    } else if (doc.owner_entity_type === "work_order") {
      isEntityScoped = await hasScopedAccess(db, input.requestingAccountId, ["vendor_manager", "technician"], {
        scopeType: "work_order",
        scopeId: doc.owner_entity_id,
      }) || await isOwnFirmsJob(db, input.requestingAccountId, doc.owner_entity_id)
        || await isOwnersBill(db, input.requestingAccountId, doc.id);
    }

    if (!isAdmin && !isEntityScoped) {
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
    isPublic: doc.access_policy === "public_approved",
    bytes,
  };
}
