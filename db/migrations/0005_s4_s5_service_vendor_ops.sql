-- 0005_s4_s5_service_vendor_ops.sql
-- IPM S4 & S5: Vendors & Technicians (D22), Service Requests (D20), Work Orders (D21),
-- Quotes & Approvals (D23), Completion QA (D24), Vendor Invoices (D25), Preventive Schedules (D31), Disputes (D32).

-- D22: Vendor Organisations & Technicians
CREATE TABLE IF NOT EXISTS vendors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE RESTRICT,
  service_categories TEXT[] NOT NULL,
  coverage_localities TEXT[] NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'offboarded')),
  approved_by UUID NULL REFERENCES accounts(id),
  approved_at TIMESTAMPTZ NULL,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS technicians (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE RESTRICT,
  person_id UUID NOT NULL REFERENCES persons(id) ON DELETE RESTRICT,
  account_id UUID NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  skills TEXT[] NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (vendor_id, person_id)
);

-- D20: Service Requests
CREATE TABLE IF NOT EXISTS service_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  tenancy_id UUID NULL REFERENCES tenancies(id) ON DELETE RESTRICT,
  requester_account_id UUID NOT NULL REFERENCES accounts(id),
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'standard' CHECK (priority IN ('emergency', 'urgent', 'standard', 'preventive')),
  liability TEXT NULL CHECK (liability IN ('owner', 'tenant', 'ipm', 'shared')),
  liability_reason TEXT NULL,
  sla_due_at TIMESTAMPTZ NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (
    status IN ('submitted', 'triaged', 'in_progress', 'resolution_pending', 'resolved', 'closed', 'reopened', 'cancelled')
  ),
  resolution_notes TEXT NULL,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- D21: Child Work Orders
CREATE TABLE IF NOT EXISTS work_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES service_requests(id) ON DELETE RESTRICT,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  trade TEXT NOT NULL,
  scope_summary TEXT NOT NULL,
  vendor_id UUID NULL REFERENCES vendors(id),
  technician_id UUID NULL REFERENCES technicians(id),
  scheduled_start TIMESTAMPTZ NULL,
  scheduled_end TIMESTAMPTZ NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'assigned', 'accepted', 'declined', 'scheduled', 'in_progress', 'evidence_submitted', 'qa_pending', 'rework', 'completed', 'cancelled')
  ),
  cancel_reason TEXT NULL,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- D23: Quotes & Approvals
CREATE TABLE IF NOT EXISTS quotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_order_id UUID NOT NULL REFERENCES work_orders(id) ON DELETE RESTRICT,
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE RESTRICT,
  revision INT NOT NULL DEFAULT 1,
  amount_paise BIGINT NOT NULL CHECK (amount_paise >= 0),
  scope_text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'approved', 'rejected', 'superseded')),
  decided_by UUID NULL REFERENCES accounts(id),
  decided_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (work_order_id, revision)
);

-- D24: Completion Evidence & Independent QA
CREATE TABLE IF NOT EXISTS completion_evidences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_order_id UUID NOT NULL REFERENCES work_orders(id) ON DELETE RESTRICT,
  submitted_by UUID NOT NULL REFERENCES accounts(id),
  evidence_document_id UUID NULL REFERENCES documents(id),
  notes TEXT NULL,
  qa_status TEXT NOT NULL DEFAULT 'pending' CHECK (qa_status IN ('pending', 'passed', 'rework_required')),
  qa_reviewer_account_id UUID NULL REFERENCES accounts(id),
  qa_notes TEXT NULL,
  reviewed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- D25: Vendor Invoices
CREATE TABLE IF NOT EXISTS vendor_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE RESTRICT,
  work_order_id UUID NOT NULL REFERENCES work_orders(id) ON DELETE RESTRICT,
  invoice_number TEXT NOT NULL,
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'approved', 'paid', 'disputed', 'rejected')),
  approved_by UUID NULL REFERENCES accounts(id),
  paid_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (vendor_id, invoice_number)
);

-- D31: Preventive Maintenance Schedules
CREATE TABLE IF NOT EXISTS recurring_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  task_type TEXT NOT NULL,
  period_key TEXT NOT NULL,
  due_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'due' CHECK (status IN ('due', 'in_progress', 'completed', 'overdue')),
  linked_inspection_id UUID NULL REFERENCES inspections(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (property_id, task_type, period_key)
);

-- D32: Disputes
CREATE TABLE IF NOT EXISTS disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  reason TEXT NOT NULL,
  amount_paise BIGINT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'closed')),
  resolution_notes TEXT NULL,
  created_by UUID NOT NULL REFERENCES accounts(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
