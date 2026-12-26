-- Rent paid for days a tenant did not use goes back only if the owner says so.
ALTER TABLE deposit_obligations ADD COLUMN IF NOT EXISTS unused_rent_paise BIGINT NOT NULL DEFAULT 0;
ALTER TABLE deposit_obligations ADD COLUMN IF NOT EXISTS unused_rent_status TEXT NULL CHECK (unused_rent_status IN ('waiting', 'approved', 'declined'));
ALTER TABLE deposit_obligations ADD COLUMN IF NOT EXISTS unused_rent_note TEXT NULL;
ALTER TABLE deposit_obligations ADD COLUMN IF NOT EXISTS unused_rent_decided_by UUID NULL;
