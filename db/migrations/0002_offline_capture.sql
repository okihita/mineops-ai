-- Offline P2H capture: idempotency key so a queued field check synced from a
-- device is created at most once even if the response is lost or two tabs race.
ALTER TABLE field_checks
  ADD COLUMN IF NOT EXISTS client_request_id text;

CREATE UNIQUE INDEX IF NOT EXISTS field_checks_client_request_id_uidx
  ON field_checks (client_request_id)
  WHERE client_request_id IS NOT NULL;
