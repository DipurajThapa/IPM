-- 0010_second_review_fixes.sql
-- The deposit the owner was asked about, the owner's answer on an earlier tenant, undone deposits, undone rent kept in its own month.

ALTER TABLE applications ADD COLUMN IF NOT EXISTS asked_deposit_paise BIGINT NULL;
UPDATE applications a SET asked_deposit_paise = l.security_deposit_paise FROM listings l
WHERE l.id = a.listing_id AND a.sent_to_owner_at IS NOT NULL AND a.asked_deposit_paise IS NULL;

ALTER TABLE tenancies ADD COLUMN IF NOT EXISTS owner_note TEXT NULL;

ALTER TABLE deposit_receipts ADD COLUMN IF NOT EXISTS undone_at TIMESTAMPTZ NULL;
DROP INDEX IF EXISTS idx_deposit_reference;
CREATE UNIQUE INDEX IF NOT EXISTS idx_deposit_reference ON deposit_receipts (LOWER(reference)) WHERE undone_at IS NULL;

UPDATE ledger_entries r SET effective_date = o.effective_date FROM ledger_entries o
WHERE r.reversal_of_entry_id = o.id AND r.source_type = 'payment_reversal' AND r.effective_date <> o.effective_date;

-- A tenant can leave on the day they arrived.
ALTER TABLE tenancies DROP CONSTRAINT IF EXISTS tenancies_check;
ALTER TABLE tenancies ADD CONSTRAINT tenancies_check CHECK (end_date >= start_date);
