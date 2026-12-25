-- 0007_owner_journey.sql
-- The owner's own answers: offer accepted, price approved, tenant approved, listing approved.

ALTER TABLE management_agreements
  ADD COLUMN IF NOT EXISTS visit_frequency TEXT NOT NULL DEFAULT 'monthly' CHECK (visit_frequency IN ('fortnightly', 'monthly', 'none')),
  ADD COLUMN IF NOT EXISTS placement_fee_paise BIGINT NOT NULL DEFAULT 0 CHECK (placement_fee_paise >= 0),
  ADD COLUMN IF NOT EXISTS offer_notes TEXT NULL,
  ADD COLUMN IF NOT EXISTS sent_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS accepted_by UUID NULL REFERENCES accounts(id),
  ADD COLUMN IF NOT EXISTS accepted_name TEXT NULL;

ALTER TABLE listings
  ADD COLUMN IF NOT EXISTS sent_to_owner_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS owner_decision TEXT NULL CHECK (owner_decision IN ('approved', 'declined')),
  ADD COLUMN IF NOT EXISTS owner_decided_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS owner_note TEXT NULL;

ALTER TABLE applications
  ADD COLUMN IF NOT EXISTS owner_summary TEXT NULL,
  ADD COLUMN IF NOT EXISTS sent_to_owner_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS owner_decision TEXT NULL CHECK (owner_decision IN ('approved', 'declined')),
  ADD COLUMN IF NOT EXISTS owner_decided_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS owner_note TEXT NULL;

ALTER TABLE quotes ADD COLUMN IF NOT EXISTS owner_note TEXT NULL;

-- A vendor without a login still finishes work. Staff record it, and the submitter stays empty.
ALTER TABLE completion_evidences ALTER COLUMN submitted_by DROP NOT NULL;

-- Wrong-password counts are looked up on every sign-in.
CREATE INDEX IF NOT EXISTS idx_audit_login_failed
  ON audit_events ((metadata_json->>'emailHash'), occurred_at) WHERE action = 'auth.login_failed';
