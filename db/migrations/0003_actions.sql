-- Closed-loop action tracking for the Action Center. Exceptions themselves are
-- derived from live shift state on each read; only human workflow state is stored.
CREATE TABLE IF NOT EXISTS ops_actions (
  action_key text PRIMARY KEY,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'acknowledged', 'resolved')),
  assignee_id uuid REFERENCES users(id) ON DELETE SET NULL,
  acknowledged_by uuid REFERENCES users(id) ON DELETE SET NULL,
  acknowledged_at timestamptz,
  resolved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  resolution_note text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ops_actions_status_idx ON ops_actions (status);
CREATE INDEX IF NOT EXISTS ops_actions_assignee_idx ON ops_actions (assignee_id);
