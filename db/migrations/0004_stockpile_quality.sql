-- Stockpile material ledger and coal quality samples for the Stockpile & Quality
-- reconciliation workspace. Movements carry a running balance so the ledger can be
-- reconciled against port_metrics.stockpile_mt; manual adjustments are posted
-- transactionally and audited.
CREATE TABLE IF NOT EXISTS stockpile_movements (
  id bigserial PRIMARY KEY,
  occurred_at timestamptz NOT NULL,
  movement_type text NOT NULL
    CHECK (movement_type IN ('Opening', 'Receipt', 'Load', 'Adjustment')),
  reference text NOT NULL,
  description text NOT NULL DEFAULT '',
  quantity_mt numeric(10, 2) NOT NULL CHECK (quantity_mt <> 0),
  balance_after_mt numeric(12, 2) NOT NULL CHECK (balance_after_mt >= 0),
  source text NOT NULL CHECK (source IN ('seed', 'manual')),
  recorded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS stockpile_movements_occurred_idx
  ON stockpile_movements (occurred_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS coal_quality_samples (
  id bigserial PRIMARY KEY,
  sampled_at timestamptz NOT NULL,
  sample_source text NOT NULL
    CHECK (sample_source IN ('ROM', 'Stockpile', 'Barge loading')),
  reference text NOT NULL DEFAULT '',
  gar_kcal integer NOT NULL CHECK (gar_kcal > 0),
  moisture_pct numeric(5, 2) NOT NULL CHECK (moisture_pct >= 0),
  ash_pct numeric(5, 2) NOT NULL CHECK (ash_pct >= 0),
  sulphur_pct numeric(5, 2) NOT NULL CHECK (sulphur_pct >= 0),
  notes text NOT NULL DEFAULT '',
  source text NOT NULL CHECK (source IN ('seed', 'manual')),
  recorded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS coal_quality_samples_sampled_idx
  ON coal_quality_samples (sampled_at DESC, id DESC);
