-- 0011_follow_up_consent_deposit_return.sql
-- Deposit given back, permission for offers about other flats, and people to call back.

ALTER TABLE deposit_obligations ADD COLUMN IF NOT EXISTS returned_at TIMESTAMPTZ NULL;
ALTER TABLE deposit_obligations ADD COLUMN IF NOT EXISTS return_reference TEXT NULL;

-- Never updated or deleted: a new row is added for each yes and each stop. The latest row for a contact counts.
CREATE TABLE IF NOT EXISTS consent_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seq BIGSERIAL NOT NULL,
  contact_key TEXT NOT NULL,
  lead_id UUID NULL REFERENCES leads(id),
  purpose TEXT NOT NULL CHECK (purpose IN ('matching_flats')),
  action TEXT NOT NULL CHECK (action IN ('given', 'withdrawn')),
  wording TEXT NOT NULL,
  source TEXT NOT NULL,
  stop_token TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_consent_contact ON consent_records (contact_key, purpose, seq DESC);
CREATE INDEX IF NOT EXISTS idx_consent_token ON consent_records (stop_token);

-- One row for each event that calls for a call back, so running the rounds twice adds nothing.
CREATE TABLE IF NOT EXISTS follow_ups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reason TEXT NOT NULL CHECK (reason IN ('missed_visit', 'not_chosen', 'moved_out', 'quiet_enquiry')),
  ref_id UUID NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT NULL,
  email TEXT NULL,
  due_on DATE NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata')::date,
  outcome TEXT NULL,
  done_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (reason, ref_id)
);
