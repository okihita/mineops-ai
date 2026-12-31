BEGIN;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL,
  name text NOT NULL,
  role text NOT NULL CHECK (role IN ('field_supervisor', 'ops_planner', 'manager')),
  title text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS shifts (
  id text PRIMARY KEY CHECK (id IN ('day', 'night')),
  label text NOT NULL,
  site text NOT NULL,
  target_mt numeric(10, 2) NOT NULL CHECK (target_mt > 0),
  hours_label text NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS shift_units (
  shift_id text NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
  unit_id text NOT NULL,
  model text NOT NULL,
  type text NOT NULL CHECK (type IN ('Dump Truck', 'Excavator', 'Dozer')),
  route text NOT NULL,
  trips integer NOT NULL DEFAULT 0 CHECK (trips >= 0),
  payload_mt numeric(10, 2) NOT NULL DEFAULT 0 CHECK (payload_mt >= 0),
  fuel_liters numeric(10, 2) NOT NULL DEFAULT 0 CHECK (fuel_liters >= 0),
  baseline_l_per_mt numeric(6, 3) NOT NULL DEFAULT 0 CHECK (baseline_l_per_mt >= 0),
  idle_minutes integer NOT NULL DEFAULT 0 CHECK (idle_minutes >= 0),
  cycle_minutes integer NOT NULL DEFAULT 0 CHECK (cycle_minutes >= 0),
  engine_hours numeric(10, 1) NOT NULL DEFAULT 0,
  service_interval_hours numeric(10, 1) NOT NULL DEFAULT 0,
  status text NOT NULL CHECK (status IN ('Hauling', 'Idle', 'Maintenance Due')),
  note text NOT NULL DEFAULT '',
  PRIMARY KEY (shift_id, unit_id)
);

CREATE TABLE IF NOT EXISTS fuel_prices (
  id bigserial PRIMARY KEY,
  price_idr_per_litre integer NOT NULL CHECK (price_idr_per_litre > 0),
  effective_from timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE SEQUENCE IF NOT EXISTS trip_manual_seq START 1;

CREATE TABLE IF NOT EXISTS trips (
  id bigserial PRIMARY KEY,
  trip_code text UNIQUE NOT NULL,
  shift_id text NOT NULL REFERENCES shifts(id),
  unit_id text NOT NULL,
  route text NOT NULL,
  payload_mt numeric(10, 2) NOT NULL CHECK (payload_mt > 0),
  fuel_liters numeric(10, 2) NOT NULL CHECK (fuel_liters > 0),
  diesel_price_idr integer NOT NULL CHECK (diesel_price_idr > 0),
  source text NOT NULL CHECK (source IN ('seed', 'manual')),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes >= 0),
  storage text NOT NULL CHECK (storage IN ('blob', 'db', 'url')),
  url text,
  data bytea,
  uploaded_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE SEQUENCE IF NOT EXISTS fuel_manual_seq START 3001;

CREATE TABLE IF NOT EXISTS fuel_issues (
  id bigserial PRIMARY KEY,
  issue_code text UNIQUE NOT NULL,
  shift_id text NOT NULL REFERENCES shifts(id),
  unit_id text NOT NULL,
  litres numeric(10, 2) NOT NULL CHECK (litres > 0 AND litres <= 5000),
  diesel_price_idr integer NOT NULL CHECK (diesel_price_idr > 0),
  note text NOT NULL DEFAULT '',
  source text NOT NULL CHECK (source IN ('seed', 'manual')),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  receipt_url text,
  receipt_attachment_id uuid REFERENCES attachments(id),
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE SEQUENCE IF NOT EXISTS work_order_seq START 2043;

CREATE TABLE IF NOT EXISTS work_orders (
  id text PRIMARY KEY,
  unit_id text NOT NULL,
  priority text NOT NULL CHECK (priority IN ('Critical', 'High', 'Routine')),
  issue text NOT NULL,
  assigned_to text NOT NULL,
  status text NOT NULL CHECK (status IN ('Open', 'In Progress', 'Resolved')),
  source_check_id uuid,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

CREATE SEQUENCE IF NOT EXISTS field_check_seq START 1001;

CREATE TABLE IF NOT EXISTS field_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  check_code text UNIQUE NOT NULL,
  shift_id text NOT NULL REFERENCES shifts(id),
  unit_id text NOT NULL,
  check_type text NOT NULL,
  inspector_id uuid REFERENCES users(id),
  inspector_name text NOT NULL,
  status text NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Verified', 'Closed')),
  notes text NOT NULL DEFAULT '',
  failed_count integer NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  work_order_id text REFERENCES work_orders(id),
  checked_at timestamptz NOT NULL DEFAULT now(),
  verified_by uuid REFERENCES users(id),
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS field_check_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  check_id uuid NOT NULL REFERENCES field_checks(id) ON DELETE CASCADE,
  item_key text NOT NULL,
  label text NOT NULL,
  result text NOT NULL CHECK (result IN ('pass', 'fail', 'na')),
  note text NOT NULL DEFAULT '',
  photo_url text,
  photo_attachment_id uuid REFERENCES attachments(id),
  sort_order integer NOT NULL DEFAULT 0,
  UNIQUE (check_id, item_key)
);

CREATE TABLE IF NOT EXISTS audit_log (
  id bigserial PRIMARY KEY,
  actor_id uuid REFERENCES users(id),
  actor_name text,
  actor_role text,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS daily_kpis (
  kpi_date date NOT NULL,
  shift_id text NOT NULL REFERENCES shifts(id),
  coal_mt numeric(10, 2) NOT NULL CHECK (coal_mt >= 0),
  target_mt numeric(10, 2) NOT NULL CHECK (target_mt > 0),
  ob_bcm numeric(10, 2) NOT NULL CHECK (ob_bcm >= 0),
  stripping_ratio numeric(6, 3) NOT NULL CHECK (stripping_ratio >= 0),
  fuel_liters numeric(10, 2) NOT NULL CHECK (fuel_liters >= 0),
  diesel_price_idr integer NOT NULL CHECK (diesel_price_idr > 0),
  diesel_cost_idr numeric(14, 2) NOT NULL CHECK (diesel_cost_idr >= 0),
  avg_cycle_min integer NOT NULL CHECK (avg_cycle_min >= 0),
  active_units integer NOT NULL CHECK (active_units >= 0),
  total_units integer NOT NULL CHECK (total_units >= 0),
  anomaly_count integer NOT NULL CHECK (anomaly_count >= 0),
  rainfall_mm numeric(6, 1) NOT NULL DEFAULT 0 CHECK (rainfall_mm >= 0),
  downtime_min integer NOT NULL DEFAULT 0 CHECK (downtime_min >= 0),
  PRIMARY KEY (kpi_date, shift_id)
);

CREATE TABLE IF NOT EXISTS barge_shipments (
  id text PRIMARY KEY,
  barge_name text NOT NULL,
  tug_name text NOT NULL,
  jetty text NOT NULL,
  destination text NOT NULL,
  coal_mt numeric(10, 2) NOT NULL CHECK (coal_mt > 0),
  quality_gar integer NOT NULL CHECK (quality_gar > 0),
  ash_pct numeric(5, 2) NOT NULL CHECK (ash_pct >= 0),
  moisture_pct numeric(5, 2) NOT NULL CHECK (moisture_pct >= 0),
  sulphur_pct numeric(5, 2) NOT NULL CHECK (sulphur_pct >= 0),
  status text NOT NULL CHECK (status IN ('Loading', 'Sailed', 'At anchorage', 'Transshipped')),
  laycan_start date NOT NULL,
  laycan_end date NOT NULL,
  demurrage_usd numeric(12, 2) NOT NULL DEFAULT 0 CHECK (demurrage_usd >= 0),
  remarks text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS port_metrics (
  id integer PRIMARY KEY CHECK (id = 1),
  stockpile_mt numeric(10, 2) NOT NULL CHECK (stockpile_mt >= 0),
  crushed_mt_today numeric(10, 2) NOT NULL DEFAULT 0,
  weighed_mt_today numeric(10, 2) NOT NULL DEFAULT 0,
  barge_loaded_mt_today numeric(10, 2) NOT NULL DEFAULT 0,
  quality_gar integer NOT NULL CHECK (quality_gar > 0),
  moisture_pct numeric(5, 2) NOT NULL,
  ash_pct numeric(5, 2) NOT NULL,
  sulphur_pct numeric(5, 2) NOT NULL,
  draft_survey_variance_pct numeric(5, 2) NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_events (
  id bigserial PRIMARY KEY,
  actor_id uuid REFERENCES users(id),
  route text NOT NULL,
  question text NOT NULL,
  intent text,
  provider text NOT NULL,
  model text,
  answer text NOT NULL,
  latency_ms integer NOT NULL CHECK (latency_ms >= 0),
  tokens_in integer NOT NULL DEFAULT 0 CHECK (tokens_in >= 0),
  tokens_out integer NOT NULL DEFAULT 0 CHECK (tokens_out >= 0),
  cost_usd numeric(12, 6) NOT NULL DEFAULT 0 CHECK (cost_usd >= 0),
  refusal boolean NOT NULL DEFAULT false,
  helpful boolean,
  feedback_comment text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_eval_runs (
  id bigserial PRIMARY KEY,
  total integer NOT NULL CHECK (total >= 0),
  passed integer NOT NULL CHECK (passed >= 0),
  failed integer NOT NULL CHECK (failed >= 0),
  pass_rate numeric(5, 2) NOT NULL CHECK (pass_rate >= 0 AND pass_rate <= 100),
  results jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_trips_shift_occurred ON trips (shift_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_fuel_issues_shift_occurred ON fuel_issues (shift_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_field_checks_checked ON field_checks (checked_at DESC);
CREATE INDEX IF NOT EXISTS idx_field_checks_unit ON field_checks (unit_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_events_created ON ai_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_events_actor ON ai_events (actor_id);

COMMIT;
