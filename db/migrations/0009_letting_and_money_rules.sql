-- 0009_letting_and_money_rules.sql
-- Finished applications, renewals the owner approves, deposit receipts, the fee for finding a tenant, part-percent fees.

ALTER TABLE applications DROP CONSTRAINT IF EXISTS applications_status_check;
ALTER TABLE applications ADD CONSTRAINT applications_status_check CHECK (status IN (
  'submitted', 'under_review', 'verification_pending', 'accepted', 'moved_in', 'rejected', 'withdrawn', 'expired'
));
-- An accepted application whose tenant already moved in blocked every later letting of the flat.
UPDATE applications a SET status = 'moved_in', reservation_expires_at = NULL
WHERE a.status = 'accepted' AND EXISTS (SELECT 1 FROM tenancies t WHERE t.application_id = a.id);
-- What a known person typed that differs from what is saved, for staff to check.
ALTER TABLE applications ADD COLUMN IF NOT EXISTS contact_note TEXT NULL;

CREATE TABLE IF NOT EXISTS tenancy_renewals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenancy_id UUID NOT NULL REFERENCES tenancies(id),
  starts_on DATE NOT NULL,
  new_end_date DATE NOT NULL,
  new_rent_paise BIGINT NOT NULL CHECK (new_rent_paise > 0),
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'approved', 'declined', 'replaced')),
  owner_note TEXT NULL,
  decided_by UUID NULL REFERENCES accounts(id),
  decided_at TIMESTAMPTZ NULL,
  created_by UUID NULL REFERENCES accounts(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (new_end_date >= starts_on)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_waiting_renewal ON tenancy_renewals (tenancy_id) WHERE status = 'waiting';

CREATE TABLE IF NOT EXISTS deposit_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenancy_id UUID NOT NULL REFERENCES tenancies(id),
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  reference TEXT NOT NULL,
  recorded_by UUID NULL REFERENCES accounts(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_deposit_reference ON deposit_receipts (LOWER(reference));

ALTER TABLE owner_statements ADD COLUMN IF NOT EXISTS placement_fee_paise BIGINT NOT NULL DEFAULT 0;
-- When the fee for finding this tenant went on a report, so it is never asked for twice.
ALTER TABLE tenancies ADD COLUMN IF NOT EXISTS finding_fee_reported_at TIMESTAMPTZ NULL;
-- Tenants who already appeared on a report before this rule existed are not billed now.
UPDATE tenancies t SET finding_fee_reported_at = NOW()
WHERE t.finding_fee_reported_at IS NULL AND EXISTS (
  SELECT 1 FROM owner_statements os WHERE os.property_id = t.property_id AND os.period_key >= TO_CHAR(t.start_date, 'YYYY-MM')
);

ALTER TABLE management_agreements ALTER COLUMN fee_value TYPE NUMERIC(14, 2);
