-- Audit trail explorer reads audit_log filtered by action category (prefix),
-- text search and newest-first pagination. Indexes keep those queries bounded
-- as the append-only log grows.
CREATE INDEX IF NOT EXISTS audit_log_created_idx
  ON audit_log (created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS audit_log_action_idx
  ON audit_log (action);

CREATE INDEX IF NOT EXISTS audit_log_entity_idx
  ON audit_log (entity_type, entity_id);
