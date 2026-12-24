-- 0002_s1_acquisition_onboarding.sql
-- IPM S1: Audit immutability, Complexes (D04), Properties (D05), Ownerships (D06),
-- Management Agreements (D09), Leads (D07), External Mappings (D08).

-- D29: Enforce append-only immutability on audit_events
CREATE OR REPLACE FUNCTION prevent_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_events is append-only; UPDATE and DELETE are prohibited';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_events_immutable ON audit_events;
CREATE TRIGGER trg_audit_events_immutable
  BEFORE UPDATE OR DELETE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_mutation();

-- D04: Complex / Building
CREATE TABLE IF NOT EXISTS complexes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  locality TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT 'Kolkata',
  address_line TEXT NOT NULL,
  pincode TEXT NULL,
  service_area_active BOOLEAN NOT NULL DEFAULT TRUE,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_complexes_name_locality
  ON complexes (LOWER(name), LOWER(locality));

-- D05: Private Property / Unit
CREATE TABLE IF NOT EXISTS properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complex_id UUID NOT NULL REFERENCES complexes(id) ON DELETE RESTRICT,
  block_tower TEXT NULL,
  private_unit_ref TEXT NULL,
  floor_number INT NULL,
  property_type TEXT NOT NULL DEFAULT 'apartment' CHECK (property_type IN ('apartment')),
  bhk INT NOT NULL CHECK (bhk BETWEEN 1 AND 10),
  carpet_area_sqft INT NULL CHECK (carpet_area_sqft IS NULL OR carpet_area_sqft > 0),
  furnishing TEXT NOT NULL DEFAULT 'unfurnished' CHECK (furnishing IN ('unfurnished', 'semi_furnished', 'fully_furnished')),
  occupancy_status TEXT NOT NULL DEFAULT 'unverified' CHECK (occupancy_status IN (
    'unverified', 'vacant_not_ready', 'ready', 'reserved', 'occupied', 'suspended', 'archived'
  )),
  readiness_status TEXT NOT NULL DEFAULT 'draft' CHECK (readiness_status IN (
    'draft', 'inspection_pending', 'remediation_required', 'ready', 'suspended'
  )),
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_properties_unique_unit
  ON properties (complex_id, LOWER(COALESCE(block_tower, '')), LOWER(private_unit_ref))
  WHERE occupancy_status <> 'archived' AND private_unit_ref IS NOT NULL;

-- D06: Ownership / Representation Authority
CREATE TABLE IF NOT EXISTS ownerships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  person_id UUID NOT NULL REFERENCES persons(id) ON DELETE RESTRICT,
  organisation_id UUID NULL REFERENCES organisations(id) ON DELETE RESTRICT,
  relationship_type TEXT NOT NULL CHECK (relationship_type IN ('owner', 'authorised_rep')),
  authority_scope TEXT NOT NULL DEFAULT 'full',
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  verified_by UUID NULL REFERENCES accounts(id),
  verified_at TIMESTAMPTZ NULL,
  valid_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  valid_until TIMESTAMPTZ NULL,
  evidence_document_id UUID NULL REFERENCES documents(id),
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ownerships_property ON ownerships (property_id, verification_status);

-- D09: Management Agreement
CREATE TABLE IF NOT EXISTS management_agreements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  owner_person_id UUID NOT NULL REFERENCES persons(id) ON DELETE RESTRICT,
  service_scope TEXT NOT NULL CHECK (service_scope IN ('full_management', 'leasing_only', 'maintenance_only')),
  fee_type TEXT NOT NULL CHECK (fee_type IN ('percentage', 'fixed_paise')),
  fee_value INT NOT NULL CHECK (fee_value >= 0),
  approval_limit_paise BIGINT NOT NULL DEFAULT 0 CHECK (approval_limit_paise >= 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_signature', 'active', 'notice', 'terminated')),
  effective_from TIMESTAMPTZ NULL,
  effective_until TIMESTAMPTZ NULL,
  signed_document_id UUID NULL REFERENCES documents(id),
  activated_by UUID NULL REFERENCES accounts(id),
  activated_at TIMESTAMPTZ NULL,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_agreement_per_property
  ON management_agreements (property_id) WHERE status = 'active';

-- D07: Lead / Enquiry Intake
CREATE TABLE IF NOT EXISTS leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key TEXT NOT NULL UNIQUE,
  source TEXT NOT NULL CHECK (source IN (
    'website_owner', 'website_tenant', 'website_vendor', 'website_contact', 'manual'
  )),
  intent TEXT NOT NULL CHECK (intent IN (
    'owner_management', 'rent_out', 'tenant_enquiry', 'vendor_empanelment', 'general'
  )),
  full_name TEXT NOT NULL,
  email TEXT NULL,
  phone TEXT NULL,
  locality TEXT NULL,
  property_summary TEXT NULL,
  notes TEXT NULL,
  consent_given BOOLEAN NOT NULL CHECK (consent_given = TRUE),
  consent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN (
    'submitted', 'validated', 'qualified', 'contact_scheduled', 'converted', 'lost', 'withdrawn'
  )),
  assigned_to UUID NULL REFERENCES accounts(id),
  converted_person_id UUID NULL REFERENCES persons(id),
  duplicate_of_lead_id UUID NULL REFERENCES leads(id),
  crm_sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (crm_sync_status IN (
    'pending', 'synced', 'failed', 'manual_fallback'
  )),
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_leads_status ON leads (status, created_at DESC);

-- D08: External ID Mapping (Zoho CRM, future ERP)
CREATE TABLE IF NOT EXISTS external_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  local_entity_type TEXT NOT NULL,
  local_entity_id UUID NOT NULL,
  provider TEXT NOT NULL,
  external_id TEXT NOT NULL,
  external_version TEXT NULL,
  last_synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (local_entity_type, local_entity_id, provider),
  UNIQUE (provider, external_id)
);
