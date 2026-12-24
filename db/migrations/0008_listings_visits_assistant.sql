-- 0008_listings_visits_assistant.sql
-- Amenities and photo order, visits a renter can move or cancel, enquiries from the website assistant.

ALTER TABLE listings ADD COLUMN IF NOT EXISTS amenities TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE documents ADD COLUMN IF NOT EXISTS sort_order INT NOT NULL DEFAULT 0;

-- Same columns as 0003 plus amenities. Still no unit, tower, floor or owner.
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
  p.furnishing,
  l.amenities
FROM listings l
JOIN properties p ON p.id = l.property_id
JOIN complexes c ON c.id = p.complex_id
WHERE l.publication_state = 'published'
  AND p.readiness_status = 'ready'
  AND p.occupancy_status = 'ready';

ALTER TABLE leads DROP CONSTRAINT IF EXISTS leads_source_check;
ALTER TABLE leads ADD CONSTRAINT leads_source_check CHECK (source IN (
  'website_owner', 'website_tenant', 'website_vendor', 'website_contact', 'website_assistant', 'manual'
));
-- What the renter wants: size, budget, move-in date, place, furnishing.
ALTER TABLE leads ADD COLUMN IF NOT EXISTS needs_json JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE appointments
  ADD COLUMN IF NOT EXISTS lead_id UUID NULL REFERENCES leads(id),
  ADD COLUMN IF NOT EXISTS manage_token_hash TEXT NULL UNIQUE;

ALTER TABLE communications ADD COLUMN IF NOT EXISTS lead_id UUID NULL REFERENCES leads(id);

-- One CRM contact can have several enquiries here, so the outside id may repeat.
ALTER TABLE external_mappings DROP CONSTRAINT IF EXISTS external_mappings_provider_external_id_key;
CREATE INDEX IF NOT EXISTS idx_external_mappings_external ON external_mappings (provider, external_id);

-- Shared counters, so the limit holds when more than one server runs.
CREATE TABLE IF NOT EXISTS request_counts (
  key TEXT NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  hits INT NOT NULL DEFAULT 1,
  PRIMARY KEY (key, window_start)
);
