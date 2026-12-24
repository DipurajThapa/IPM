-- 0003_s2_readiness_rentals.sql
-- IPM S2: Inspections (D10), Assets/Keys (D11), Listings (D12) & Public View (D34),
-- Appointments (D13), Applications (D14), Verification Cases (D15).

-- D10: Inspections
CREATE TABLE IF NOT EXISTS inspections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  tenancy_id UUID NULL,
  inspection_type TEXT NOT NULL CHECK (inspection_type IN ('readiness', 'move_in', 'move_out', 'preventive')),
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'in_progress', 'completed', 'cancelled')),
  inspector_account_id UUID NULL REFERENCES accounts(id),
  scheduled_at TIMESTAMPTZ NULL,
  completed_at TIMESTAMPTZ NULL,
  summary_notes TEXT NULL,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inspection_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inspection_id UUID NOT NULL REFERENCES inspections(id) ON DELETE CASCADE,
  room_or_asset TEXT NOT NULL,
  condition_rating TEXT NOT NULL CHECK (condition_rating IN ('good', 'fair', 'defect', 'urgent_defect')),
  notes TEXT NULL,
  evidence_document_id UUID NULL REFERENCES documents(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- D11: Asset & Key Custody Register
CREATE TABLE IF NOT EXISTS property_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  asset_type TEXT NOT NULL CHECK (asset_type IN ('key_set', 'appliance', 'fixture', 'meter')),
  label TEXT NOT NULL,
  condition_status TEXT NOT NULL DEFAULT 'good',
  custody_holder TEXT NULL,
  restricted_access_note TEXT NULL,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- D12: Rental Listings (Private source; public_view D34 redacts private unit details)
CREATE TABLE IF NOT EXISTS listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  revision INT NOT NULL DEFAULT 1,
  public_slug TEXT NOT NULL UNIQUE,
  headline TEXT NOT NULL,
  description TEXT NOT NULL,
  monthly_rent_paise BIGINT NOT NULL CHECK (monthly_rent_paise > 0),
  security_deposit_paise BIGINT NOT NULL CHECK (security_deposit_paise >= 0),
  available_from DATE NOT NULL,
  publication_state TEXT NOT NULL DEFAULT 'draft' CHECK (
    publication_state IN ('draft', 'review', 'published', 'paused', 'reserved', 'let', 'withdrawn', 'archived')
  ),
  reserved_until TIMESTAMPTZ NULL,
  last_verified_at TIMESTAMPTZ NULL,
  approved_by UUID NULL REFERENCES accounts(id),
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_listing_per_property
  ON listings (property_id)
  WHERE publication_state IN ('published', 'reserved');

-- D34: Redacted Public Listing Projection (never exposes unit_ref, block_tower, floor_number, or owner)
CREATE OR REPLACE VIEW listing_public_view AS
SELECT
  l.id AS listing_id,
  l.public_slug,
  l.headline,
  l.description,
  l.monthly_rent_paise,
  l.security_deposit_paise,
  l.available_from,
  l.publication_state,
  l.last_verified_at,
  c.name AS complex_name,
  c.locality,
  c.city,
  p.bhk,
  p.carpet_area_sqft,
  p.furnishing
FROM listings l
JOIN properties p ON p.id = l.property_id
JOIN complexes c ON c.id = p.complex_id
WHERE l.publication_state = 'published'
  AND p.readiness_status = 'ready'
  AND p.occupancy_status = 'ready';

-- D13: Appointments (Viewings & Service Visits)
CREATE TABLE IF NOT EXISTS appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_type TEXT NOT NULL CHECK (appointment_type IN ('viewing', 'inspection', 'work_order_visit')),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  resource_account_id UUID NULL REFERENCES accounts(id),
  party_person_id UUID NULL REFERENCES persons(id),
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'attended', 'missed', 'cancelled')),
  cancel_reason TEXT NULL,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_at > start_at)
);

CREATE INDEX IF NOT EXISTS idx_appointments_property_time
  ON appointments (property_id, start_at, end_at) WHERE status = 'scheduled';
CREATE INDEX IF NOT EXISTS idx_appointments_resource_time
  ON appointments (resource_account_id, start_at, end_at) WHERE status = 'scheduled' AND resource_account_id IS NOT NULL;

-- D14: Rental Applications (exclusive reservation enforced)
CREATE TABLE IF NOT EXISTS applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE RESTRICT,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  applicant_person_id UUID NOT NULL REFERENCES persons(id) ON DELETE RESTRICT,
  proposed_rent_paise BIGINT NOT NULL CHECK (proposed_rent_paise > 0),
  proposed_move_in DATE NOT NULL,
  consent_given BOOLEAN NOT NULL CHECK (consent_given = TRUE),
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (
    status IN ('submitted', 'under_review', 'verification_pending', 'accepted', 'rejected', 'withdrawn', 'expired')
  ),
  reservation_expires_at TIMESTAMPTZ NULL,
  decision_reason TEXT NULL,
  decided_by UUID NULL REFERENCES accounts(id),
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- R04 / T07: Prevent two active exclusive accepted reservations for the same property
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_reservation_per_property
  ON applications (property_id)
  WHERE status = 'accepted';

-- D15: Restricted Verification Cases
CREATE TABLE IF NOT EXISTS verification_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_type TEXT NOT NULL CHECK (subject_type IN ('applicant', 'owner', 'vendor')),
  subject_id UUID NOT NULL,
  check_type TEXT NOT NULL,
  consent_recorded BOOLEAN NOT NULL CHECK (consent_recorded = TRUE),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'passed', 'failed', 'expired')),
  verifier_account_id UUID NULL REFERENCES accounts(id),
  evidence_document_id UUID NULL REFERENCES documents(id),
  expires_at TIMESTAMPTZ NULL,
  notes TEXT NULL,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
