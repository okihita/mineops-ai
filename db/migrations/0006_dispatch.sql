-- Dispatch board: manual haul-truck assignments to active shift routes with
-- live cycle status and queue position. One active assignment per truck per
-- shift; lanes and loading equipment are derived from the shift roster, not
-- from live GPS/telematics (none is connected).
CREATE TABLE IF NOT EXISTS dispatch_assignments (
  id bigserial PRIMARY KEY,
  shift_id text NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
  truck_unit_id text NOT NULL CHECK (truck_unit_id <> ''),
  route text NOT NULL CHECK (route <> ''),
  status text NOT NULL
    CHECK (status IN ('Queued', 'Loading', 'Hauling', 'Dumping', 'Returning', 'Idle')),
  cycles_completed integer NOT NULL DEFAULT 0 CHECK (cycles_completed >= 0),
  target_cycles integer NOT NULL CHECK (target_cycles > 0),
  queue_position integer NOT NULL DEFAULT 1 CHECK (queue_position > 0),
  assigned_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (shift_id, truck_unit_id)
);

CREATE INDEX IF NOT EXISTS dispatch_assignments_shift_idx
  ON dispatch_assignments (shift_id, route, queue_position);
