-- A tenant who paid for a repair the owner is responsible for: the owner approves the bill and it comes off the rent.
CREATE TABLE IF NOT EXISTS tenant_bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES service_requests(id),
  tenancy_id UUID NOT NULL REFERENCES tenancies(id),
  property_id UUID NOT NULL REFERENCES properties(id),
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  bill_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'approved', 'declined', 'paid_back')),
  owner_note TEXT NULL,
  decided_by UUID NULL REFERENCES accounts(id),
  decided_at TIMESTAMPTZ NULL,
  created_by UUID NOT NULL REFERENCES accounts(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS tenant_bills_one_per_repair ON tenant_bills (request_id) WHERE status <> 'declined';

-- Rent paid for days after the tenant left, to be given back with the deposit.
ALTER TABLE deposit_obligations ADD COLUMN IF NOT EXISTS advance_due_back_paise BIGINT NOT NULL DEFAULT 0;
