-- One live bill per job, and a reference is the same reference in any letter case.
-- A database that already holds a double keeps running: that index is skipped with a warning, and the app's own checks still stop new doubles.
DO $$ BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS vendor_invoices_one_per_job ON vendor_invoices (work_order_id) WHERE status <> 'rejected';
EXCEPTION WHEN unique_violation THEN RAISE WARNING 'Doubles already recorded, index skipped: vendor_invoices_one_per_job';
END $$;
DO $$ BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS vendor_invoices_number_any_case ON vendor_invoices (vendor_id, LOWER(invoice_number));
EXCEPTION WHEN unique_violation THEN RAISE WARNING 'Doubles already recorded, index skipped: vendor_invoices_number_any_case';
END $$;
DO $$ BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS payments_reference_any_case ON payments (provider, LOWER(provider_txn_ref));
EXCEPTION WHEN unique_violation THEN RAISE WARNING 'Doubles already recorded, index skipped: payments_reference_any_case';
END $$;

ALTER TABLE guide_posts ADD COLUMN IF NOT EXISTS first_published_at TIMESTAMPTZ NULL;
UPDATE guide_posts SET first_published_at = published_at WHERE published AND first_published_at IS NULL;
