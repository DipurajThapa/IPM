import type { DbClient } from "@/db/client";

/** A listing needs a photo before it can be published. */
export async function addPhoto(db: DbClient, listingId: string): Promise<void> {
  await db.query(
    `INSERT INTO documents (classification, owner_entity_type, owner_entity_id, storage_key, original_filename, mime_type, size_bytes, sha256_hash, access_policy)
     VALUES ('public_listing_media', 'listing', $1::uuid, $2, 'photo-1.jpg', 'image/jpeg', 1, 'test', 'public_approved')`,
    [listingId, `public_listing_media/${listingId}/${crypto.randomUUID()}.jpg`]
  );
}
