BEGIN;

CREATE TABLE IF NOT EXISTS tottyn_mail.bulk_runs (
  id uuid PRIMARY KEY,
  mode text NOT NULL CHECK (mode IN ('single','multiple')),
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running','paused','completed','cancelled')),
  target integer NOT NULL CHECK (target > 0),
  sent_count integer NOT NULL DEFAULT 0 CHECK (sent_count >= 0),
  failed_count integer NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  campaigns jsonb NOT NULL,
  halfway_notified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
ALTER TABLE tottyn_mail.bulk_runs ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE tottyn_mail.bulk_runs
  ADD COLUMN IF NOT EXISTS active_seconds double precision,
  ADD COLUMN IF NOT EXISTS running_since timestamptz;

UPDATE tottyn_mail.bulk_runs AS run
SET active_seconds = CASE WHEN status = 'running' THEN 0 ELSE GREATEST(0, extract(epoch FROM (
      COALESCE(finished_at, (SELECT max(created_at) FROM tottyn_notifications.items
        WHERE event_key LIKE 'bmailer:' || run.id::text || ':pause:%'), updated_at) - started_at
    ))) END,
    running_since = CASE WHEN status = 'running' THEN started_at END
WHERE active_seconds IS NULL;

ALTER TABLE tottyn_mail.bulk_runs
  ALTER COLUMN active_seconds SET DEFAULT 0,
  ALTER COLUMN active_seconds SET NOT NULL,
  ALTER COLUMN running_since SET DEFAULT clock_timestamp();

CREATE OR REPLACE FUNCTION tottyn_mail.track_bulk_run_time() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  transition_at timestamptz := COALESCE(NEW.finished_at, clock_timestamp());
BEGIN
  IF OLD.status = 'running' THEN
    NEW.active_seconds := OLD.active_seconds + GREATEST(0, extract(epoch FROM transition_at - OLD.running_since));
  END IF;
  NEW.running_since := CASE WHEN NEW.status = 'running' THEN transition_at ELSE NULL END;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS bulk_run_time ON tottyn_mail.bulk_runs;
CREATE TRIGGER bulk_run_time BEFORE UPDATE OF status ON tottyn_mail.bulk_runs
FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION tottyn_mail.track_bulk_run_time();

CREATE UNIQUE INDEX IF NOT EXISTS bulk_mail_one_active_run
  ON tottyn_mail.bulk_runs ((true)) WHERE status IN ('running','paused');

CREATE TABLE IF NOT EXISTS tottyn_mail.bulk_recipients (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  run_id uuid NOT NULL REFERENCES tottyn_mail.bulk_runs(id) ON DELETE CASCADE,
  lead_serial_number text NOT NULL,
  account_id uuid NOT NULL REFERENCES tottyn_mail.accounts(id) ON DELETE RESTRICT,
  recipient text NOT NULL,
  campaign_index integer NOT NULL CHECK (campaign_index >= 0),
  sender_name text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sending','sent','review','cancelled')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  message text,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  sent_at timestamptz,
  lease uuid
);
ALTER TABLE tottyn_mail.bulk_recipients ADD COLUMN IF NOT EXISTS ledger_send_id bigint REFERENCES tottyn_mail.sends(id) ON DELETE SET NULL;
ALTER TABLE tottyn_mail.bulk_recipients ADD COLUMN IF NOT EXISTS heartbeat_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE tottyn_mail.bulk_recipients ADD COLUMN IF NOT EXISTS smtp_accepted_at timestamptz;
ALTER TABLE tottyn_mail.bulk_recipients ADD COLUMN IF NOT EXISTS last_attempt_at timestamptz;
ALTER TABLE tottyn_mail.bulk_recipients ADD COLUMN IF NOT EXISTS last_retry_delay_seconds integer;


CREATE UNIQUE INDEX IF NOT EXISTS bulk_mail_recipient_unique
  ON tottyn_mail.bulk_recipients(run_id, lead_serial_number, lower(recipient));
CREATE INDEX IF NOT EXISTS bulk_mail_queue_ready
  ON tottyn_mail.bulk_recipients(account_id,next_attempt_at, id) WHERE status='queued';
CREATE INDEX IF NOT EXISTS bulk_mail_review
  ON tottyn_mail.bulk_recipients(created_at DESC) WHERE status='review';

COMMIT;
