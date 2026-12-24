-- 0001_s0_foundation.sql
-- IPM S0 Foundation: Identity, Scoped Role Grants, Private Documents, Audit, Outbox, Rules
-- All timestamps UTC; INR amounts (in later migrations) as integer paise (DEC-08).
-- gen_random_uuid() is built into PostgreSQL 13+ (no pgcrypto extension required).

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- D01: Canonical Person
CREATE TABLE IF NOT EXISTS persons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  email TEXT NULL,
  phone TEXT NULL,
  locale TEXT NOT NULL DEFAULT 'en-IN',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_persons_email_active
  ON persons (LOWER(email)) WHERE email IS NOT NULL AND status = 'active';

-- D03: Organisation (IPM, Vendor Org, Owner Entity)
CREATE TABLE IF NOT EXISTS organisations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_type TEXT NOT NULL CHECK (org_type IN ('ipm', 'vendor', 'owner_entity')),
  legal_name TEXT NOT NULL,
  display_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'offboarded')),
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- D02: Account
CREATE TABLE IF NOT EXISTS accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id UUID NOT NULL REFERENCES persons(id) ON DELETE RESTRICT,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending_invite', 'active', 'suspended', 'revoked')),
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  last_login_at TIMESTAMPTZ NULL,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_accounts_email_lower ON accounts (LOWER(email));

-- F04: Single-use expiring invitations
CREATE TABLE IF NOT EXISTS invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id UUID NOT NULL REFERENCES persons(id) ON DELETE RESTRICT,
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN (
    'applicant', 'owner', 'owner_rep', 'tenant',
    'vendor_manager', 'technician', 'admin', 'integration_service'
  )),
  scope_type TEXT NOT NULL CHECK (scope_type IN (
    'global', 'organisation', 'property', 'tenancy', 'work_order'
  )),
  scope_id UUID NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ NULL,
  created_by UUID NULL REFERENCES accounts(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- D02: Scoped Role Grants (relationship-based authorisation)
CREATE TABLE IF NOT EXISTS role_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  role TEXT NOT NULL CHECK (role IN (
    'visitor', 'applicant', 'owner', 'owner_rep', 'tenant',
    'vendor_manager', 'technician', 'admin', 'integration_service'
  )),
  scope_type TEXT NOT NULL CHECK (scope_type IN (
    'global', 'organisation', 'property', 'tenancy', 'work_order'
  )),
  scope_id UUID NULL,
  effective_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  effective_until TIMESTAMPTZ NULL,
  revoked_at TIMESTAMPTZ NULL,
  granted_by UUID NULL REFERENCES accounts(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_role_grants_account_active
  ON role_grants (account_id, role, scope_type, scope_id)
  WHERE revoked_at IS NULL;

-- Sessions (revocable server-side sessions for offboarding / T22)
CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NULL,
  ip_address TEXT NULL,
  user_agent TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_account ON sessions (account_id) WHERE revoked_at IS NULL;

-- D27: Private Document Metadata (files stored in private vault)
CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classification TEXT NOT NULL CHECK (classification IN (
    'public_listing_media', 'inspection_photo', 'agreement',
    'verification_evidence', 'work_order_evidence', 'invoice', 'statement', 'general'
  )),
  owner_entity_type TEXT NOT NULL,
  owner_entity_id UUID NOT NULL,
  storage_key TEXT NOT NULL UNIQUE,
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
  sha256_hash TEXT NOT NULL,
  access_policy TEXT NOT NULL DEFAULT 'private' CHECK (access_policy IN ('private', 'public_approved')),
  uploaded_by UUID NULL REFERENCES accounts(id),
  expires_at TIMESTAMPTZ NULL,
  deleted_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_documents_entity ON documents (owner_entity_type, owner_entity_id) WHERE deleted_at IS NULL;

-- D29: Append-only Audit Events
CREATE TABLE IF NOT EXISTS audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor_account_id UUID NULL,
  actor_role TEXT NULL,
  scope_type TEXT NULL,
  scope_id UUID NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID NULL,
  action TEXT NOT NULL,
  correlation_id TEXT NOT NULL,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_events (entity_type, entity_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_events (actor_account_id, occurred_at DESC);

-- D30: Durable Transactional Outbox
CREATE TABLE IF NOT EXISTS outbox_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  schema_version INT NOT NULL DEFAULT 1,
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  entity_version INT NOT NULL DEFAULT 1,
  correlation_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  payload_json JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN (
    'queued', 'processing', 'succeeded', 'retry_scheduled', 'failed_quarantined'
  )),
  attempts INT NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_error TEXT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_outbox_pending
  ON outbox_events (next_attempt_at)
  WHERE status IN ('queued', 'retry_scheduled');

-- D30: Validated Integration Inbox
CREATE TABLE IF NOT EXISTS integration_inbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL,
  external_event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'processed', 'failed', 'ignored')),
  error_message TEXT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ NULL,
  UNIQUE (provider, external_event_id)
);

-- D33 / F50: Versioned Rule & Policy Configuration
CREATE TABLE IF NOT EXISTS rule_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_key TEXT NOT NULL,
  version INT NOT NULL DEFAULT 1,
  value_json JSONB NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by UUID NULL REFERENCES accounts(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (rule_key, version)
);
