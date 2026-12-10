BEGIN;
CREATE SCHEMA IF NOT EXISTS tottyn_mail;
CREATE TABLE IF NOT EXISTS tottyn_mail.settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  daily_limit integer NOT NULL DEFAULT 200 CHECK (daily_limit BETWEEN 1 AND 100000),
  cooldown_min integer NOT NULL DEFAULT 30 CHECK (cooldown_min BETWEEN 30 AND 90),
  cooldown_max integer NOT NULL DEFAULT 90 CHECK (cooldown_max BETWEEN cooldown_min AND 90)
);
ALTER TABLE tottyn_mail.settings ADD COLUMN IF NOT EXISTS next_send_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE tottyn_mail.settings ADD COLUMN IF NOT EXISTS cooldown_seconds integer NOT NULL DEFAULT 0 CHECK (cooldown_seconds BETWEEN 0 AND 90);
CREATE TABLE IF NOT EXISTS tottyn_mail.schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
DO $cooldown_migration$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM tottyn_mail.schema_migrations WHERE name='send-cooldown-after-delivery-v1') THEN
    UPDATE tottyn_mail.settings SET next_send_at=now(),cooldown_seconds=0;
    INSERT INTO tottyn_mail.schema_migrations(name) VALUES ('send-cooldown-after-delivery-v1');
  END IF;
END;
$cooldown_migration$;
INSERT INTO tottyn_mail.settings DEFAULT VALUES ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS tottyn_mail.accounts (
  id uuid PRIMARY KEY,
  provider text NOT NULL,
  name text NOT NULL,
  email text UNIQUE NOT NULL,
  host text NOT NULL,
  port integer NOT NULL CHECK (port IN (465, 587, 2525)),
  username text NOT NULL,
  secret text NOT NULL,
  next_send_at timestamptz NOT NULL DEFAULT now(),
  revision integer NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS tottyn_mail.tests (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES tottyn_mail.accounts(id) ON DELETE CASCADE,
  revision integer NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sending','passed','failed')),
  queued_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  message text
);
ALTER TABLE tottyn_mail.tests DROP CONSTRAINT IF EXISTS tests_status_check;
ALTER TABLE tottyn_mail.tests ADD CONSTRAINT tests_status_check CHECK (status IN ('queued','sending','passed','failed','unknown'));
CREATE INDEX IF NOT EXISTS mailbox_tests_account ON tottyn_mail.tests(account_id, id DESC);
CREATE UNIQUE INDEX IF NOT EXISTS mailbox_test_active ON tottyn_mail.tests(account_id)
  WHERE status IN ('queued','sending');
ALTER TABLE tottyn_mail.accounts ADD COLUMN IF NOT EXISTS last_selected_at timestamptz;
ALTER TABLE tottyn_mail.accounts ADD COLUMN IF NOT EXISTS bulk_next_send_at timestamptz NOT NULL DEFAULT now();
DROP INDEX IF EXISTS tottyn_mail.mailbox_sends_queue;
CREATE TABLE IF NOT EXISTS tottyn_mail.sends (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES tottyn_mail.accounts(id) ON DELETE CASCADE,
  recipient text NOT NULL,
  sender_name text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'sending' CHECK (status IN ('queued','sending','sent','failed','unknown')),
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  sent_at timestamptz,
  message text
);
ALTER TABLE tottyn_mail.sends ALTER COLUMN status SET DEFAULT 'sending';
CREATE INDEX IF NOT EXISTS mailbox_sends_active_account ON tottyn_mail.sends(account_id,id) WHERE status='sending';
ALTER TABLE tottyn_mail.tests ADD COLUMN IF NOT EXISTS ledger_send_id bigint REFERENCES tottyn_mail.sends(id) ON DELETE SET NULL;
ALTER TABLE tottyn_mail.tests ADD COLUMN IF NOT EXISTS heartbeat_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE tottyn_mail.sends ADD COLUMN IF NOT EXISTS bulk_run_id uuid;
ALTER TABLE tottyn_mail.sends ADD COLUMN IF NOT EXISTS bulk_recipient_id bigint;
ALTER TABLE tottyn_mail.sends ADD COLUMN IF NOT EXISTS campaign_index integer;
ALTER TABLE tottyn_mail.sends ADD COLUMN IF NOT EXISTS queue_entered_at timestamptz;
ALTER TABLE tottyn_mail.sends ADD COLUMN IF NOT EXISTS claimed_at timestamptz;
ALTER TABLE tottyn_mail.sends ADD COLUMN IF NOT EXISTS smtp_accepted_at timestamptz;
ALTER TABLE tottyn_mail.sends ADD COLUMN IF NOT EXISTS finalized_at timestamptz;
ALTER TABLE tottyn_mail.sends ADD COLUMN IF NOT EXISTS heartbeat_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE tottyn_mail.sends ADD COLUMN IF NOT EXISTS smtp_started_at timestamptz;
ALTER TABLE tottyn_mail.sends ADD COLUMN IF NOT EXISTS outcome text;
ALTER TABLE tottyn_mail.sends ADD COLUMN IF NOT EXISTS retry_count integer NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS mailbox_sends_bulk_run ON tottyn_mail.sends(bulk_run_id,id) WHERE bulk_run_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS mailbox_sends_account_day ON tottyn_mail.sends(account_id, created_at)
  WHERE status IN ('queued','sending','sent','unknown');
COMMIT;
