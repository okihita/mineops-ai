-- Shift handover sign-off: immutable snapshot per shift and report date.
-- Publishing supersedes an unacknowledged Published row; an Acknowledged row is
-- locked. At most one active (Published or Acknowledged) row per shift/date.
CREATE TABLE IF NOT EXISTS shift_handovers (
  id bigserial PRIMARY KEY,
  shift_id text NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
  report_date date NOT NULL,
  status text NOT NULL
    CHECK (status IN ('Published', 'Acknowledged', 'Superseded')),
  coal_mt numeric(10, 2) NOT NULL CHECK (coal_mt >= 0),
  target_mt numeric(10, 2) NOT NULL CHECK (target_mt >= 0),
  attainment_pct numeric(5, 1) NOT NULL CHECK (attainment_pct >= 0),
  gap_mt numeric(10, 2) NOT NULL CHECK (gap_mt >= 0),
  risk_count integer NOT NULL DEFAULT 0 CHECK (risk_count >= 0),
  open_action_count integer NOT NULL DEFAULT 0 CHECK (open_action_count >= 0),
  snapshot jsonb NOT NULL,
  prepared_note text NOT NULL DEFAULT '',
  prepared_by uuid REFERENCES users(id) ON DELETE SET NULL,
  prepared_at timestamptz NOT NULL DEFAULT now(),
  acknowledged_by uuid REFERENCES users(id) ON DELETE SET NULL,
  acknowledged_note text,
  acknowledged_at timestamptz,
  supersedes_id bigint REFERENCES shift_handovers(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS shift_handovers_shift_idx
  ON shift_handovers (shift_id, report_date DESC, id DESC);

CREATE UNIQUE INDEX IF NOT EXISTS shift_handovers_active_idx
  ON shift_handovers (shift_id, report_date)
  WHERE status IN ('Published', 'Acknowledged');
