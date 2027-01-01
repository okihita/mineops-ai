-- Weighbridge register and atomic CSV import batches. Tickets are the
-- weighbridge source record that the Stockpile & Quality weighbridge check and
-- Port & Barge stockpile snapshot reconcile against. No hardware feed is
-- connected; manual and CSV rows enter through POST /api/weighbridge with RBAC,
-- validation, duplicate rejection and audit logging.
CREATE TABLE IF NOT EXISTS weighbridge_import_batches (
  id bigserial PRIMARY KEY,
  filename text NOT NULL,
  row_count integer NOT NULL CHECK (row_count > 0),
  total_net_mt numeric(12, 2) NOT NULL CHECK (total_net_mt > 0),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS weighbridge_tickets (
  id bigserial PRIMARY KEY,
  ticket_no text UNIQUE NOT NULL CHECK (ticket_no <> ''),
  occurred_at timestamptz NOT NULL,
  shift_id text NOT NULL CHECK (shift_id IN ('day', 'night')),
  unit_id text NOT NULL CHECK (unit_id <> ''),
  route text NOT NULL CHECK (route <> ''),
  destination text NOT NULL
    CHECK (destination IN ('Jetty stockpile', 'ROM stockpile', 'Barge loading')),
  gross_mt numeric(8, 2) NOT NULL CHECK (gross_mt > 0),
  tare_mt numeric(8, 2) NOT NULL CHECK (tare_mt > 0),
  net_mt numeric(8, 2) NOT NULL CHECK (net_mt > 0),
  source text NOT NULL CHECK (source IN ('seed', 'manual', 'import')),
  import_batch_id bigint REFERENCES weighbridge_import_batches(id) ON DELETE SET NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (gross_mt > tare_mt),
  CHECK (net_mt = gross_mt - tare_mt)
);

CREATE INDEX IF NOT EXISTS weighbridge_tickets_occurred_idx
  ON weighbridge_tickets (occurred_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS weighbridge_tickets_batch_idx
  ON weighbridge_tickets (import_batch_id);
CREATE INDEX IF NOT EXISTS weighbridge_tickets_shift_idx
  ON weighbridge_tickets (shift_id, occurred_at DESC);
