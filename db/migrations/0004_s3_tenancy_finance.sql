-- 0004_s3_tenancy_finance.sql
-- IPM S3: Tenancies (D16), Charges (D17), Payments & Allocations (D18),
-- Deposits (D19), Immutable Ledger (D36), Owner Statements (D26).

-- D16: Tenancy
CREATE TABLE IF NOT EXISTS tenancies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  application_id UUID NULL REFERENCES applications(id) ON DELETE RESTRICT,
  agreement_document_id UUID NULL REFERENCES documents(id),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  monthly_rent_paise BIGINT NOT NULL CHECK (monthly_rent_paise > 0),
  security_deposit_paise BIGINT NOT NULL CHECK (security_deposit_paise >= 0),
  rent_due_day INT NOT NULL DEFAULT 5 CHECK (rent_due_day BETWEEN 1 AND 28),
  status TEXT NOT NULL DEFAULT 'agreement_draft' CHECK (
    status IN ('agreement_draft', 'signed', 'move_in_pending', 'active', 'notice', 'ended', 'voided')
  ),
  move_in_inspection_id UUID NULL REFERENCES inspections(id),
  move_out_inspection_id UUID NULL REFERENCES inspections(id),
  keys_returned BOOLEAN NOT NULL DEFAULT FALSE,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_date > start_date)
);

-- R04 / T07: Prevent overlapping confirmed/active whole-unit tenancies
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_tenancy_per_property
  ON tenancies (property_id)
  WHERE status IN ('signed', 'move_in_pending', 'active', 'notice');

CREATE TABLE IF NOT EXISTS tenancy_parties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenancy_id UUID NOT NULL REFERENCES tenancies(id) ON DELETE CASCADE,
  person_id UUID NOT NULL REFERENCES persons(id) ON DELETE RESTRICT,
  party_role TEXT NOT NULL CHECK (party_role IN ('primary_tenant', 'co_tenant', 'guarantor')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenancy_id, person_id)
);

-- D17: Charges (Unique per tenancy + period_key + category prevents duplicate rent charges)
CREATE TABLE IF NOT EXISTS charges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenancy_id UUID NOT NULL REFERENCES tenancies(id) ON DELETE RESTRICT,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  category TEXT NOT NULL CHECK (category IN ('rent', 'maintenance_recovery', 'utility', 'late_fee', 'other')),
  period_key TEXT NOT NULL,
  due_date DATE NOT NULL,
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL DEFAULT 'due' CHECK (status IN ('due', 'partial', 'paid', 'overdue', 'disputed', 'waived')),
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenancy_id, period_key, category)
);

-- D18: Payments & Allocations
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenancy_id UUID NULL REFERENCES tenancies(id) ON DELETE RESTRICT,
  payer_person_id UUID NULL REFERENCES persons(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL DEFAULT 'manual_bank_transfer',
  provider_txn_ref TEXT NOT NULL,
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  reconciliation_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    reconciliation_status IN ('pending', 'reconciled', 'disputed', 'reversed')
  ),
  evidence_document_id UUID NULL REFERENCES documents(id),
  reconciled_by UUID NULL REFERENCES accounts(id),
  reconciled_at TIMESTAMPTZ NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, provider_txn_ref)
);

CREATE TABLE IF NOT EXISTS payment_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES payments(id) ON DELETE RESTRICT,
  charge_id UUID NOT NULL REFERENCES charges(id) ON DELETE RESTRICT,
  allocated_paise BIGINT NOT NULL CHECK (allocated_paise > 0),
  is_reversed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- D19: Deposit Obligations
CREATE TABLE IF NOT EXISTS deposit_obligations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenancy_id UUID NOT NULL UNIQUE REFERENCES tenancies(id) ON DELETE RESTRICT,
  expected_paise BIGINT NOT NULL CHECK (expected_paise >= 0),
  received_paise BIGINT NOT NULL DEFAULT 0 CHECK (received_paise >= 0),
  approved_deductions_paise BIGINT NOT NULL DEFAULT 0 CHECK (approved_deductions_paise >= 0),
  refunded_paise BIGINT NOT NULL DEFAULT 0 CHECK (refunded_paise >= 0),
  disputed_paise BIGINT NOT NULL DEFAULT 0 CHECK (disputed_paise >= 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'held', 'settlement_pending', 'settled', 'disputed')),
  version INT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- D36: Immutable Financial Subledger
CREATE TABLE IF NOT EXISTS ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type TEXT NOT NULL,
  source_id UUID NOT NULL,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  tenancy_id UUID NULL REFERENCES tenancies(id) ON DELETE RESTRICT,
  account_code TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('debit', 'credit')),
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  effective_date DATE NOT NULL DEFAULT CURRENT_DATE,
  reversal_of_entry_id UUID NULL REFERENCES ledger_entries(id),
  created_by UUID NULL REFERENCES accounts(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION prevent_ledger_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'ledger_entries is immutable; use reversal_of_entry_id instead';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_ledger_entries_immutable ON ledger_entries;
CREATE TRIGGER trg_ledger_entries_immutable
  BEFORE UPDATE OR DELETE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation();

-- D26: Owner Statements / Settlements
CREATE TABLE IF NOT EXISTS owner_statements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  owner_person_id UUID NOT NULL REFERENCES persons(id) ON DELETE RESTRICT,
  period_key TEXT NOT NULL,
  gross_rent_collected_paise BIGINT NOT NULL DEFAULT 0,
  approved_expenses_paise BIGINT NOT NULL DEFAULT 0,
  management_fee_paise BIGINT NOT NULL DEFAULT 0,
  net_payable_paise BIGINT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'settled', 'disputed')),
  payout_ref TEXT NULL,
  settled_at TIMESTAMPTZ NULL,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (property_id, period_key)
);
